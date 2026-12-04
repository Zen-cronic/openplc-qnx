// SPDX-License-Identifier: GPL-3.0-only
/* fake_rpi_gpio: a stand-in for QNX's rpi_gpio resource manager, for testing the
 * bench rig's code on the QEMU target without a Raspberry Pi. It is not QNX's
 * rpi_gpio and drives no hardware.
 *
 *   /dev/gpio/msg    the same _IO_MSG messages as rpi_gpio (QNX's <sys/rpi_gpio.h>):
 *                    SET_SELECT, GET_SELECT, PUD, WRITE, READ, PWM_SETUP, PWM_DUTY,
 *                    ADD_EVENT (a registered pulse per edge, as plant/pi_io.c asks)
 *   /dev/gpio/fake   the test side:
 *                    echo 22=0 > /dev/gpio/fake   drive input GPIO 22 low (a hand in a beam)
 *                    echo clear > /dev/gpio/fake  empty the write log
 *                    cat /dev/gpio/fake           every pin that was set up, then the log:
 *                    one line per pin change, "<CLOCK_MONOTONIC ns> gpio <n> <what> <value>",
 *                    the same clock as lineplant and linekill
 *
 * Where rpi_gpio's behaviour is not in its header, this follows what
 * plant/pi_io.c assumes ([unverified] there): WRITE only to an output, READ only
 * from an input, PWM only on the Pi 5's hardware-PWM pins (12, 13, 18, 19).
 * So a pass here means our side of the messages is consistent, not that
 * rpi_gpio behaves this way. -n refuses all PWM, to try the fallbacks.
 *
 *   fake_rpi_gpio [-n]      runs in the foreground; start it with & */
#include <errno.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/iofunc.h>
#include <sys/dispatch.h>
#include <sys/neutrino.h>
#include <sys/rpi_gpio.h>

#define NPIN   28
#define NLOG   512
#define LOGLEN 64

struct pin {
    int used;
    unsigned func, pud;
    int level;                 /* output: last write; input: what the outside drives */
    unsigned pwm_hz, pwm_range, pwm_duty, pwm_on;
    unsigned detect;           /* RPI_EVENT_EDGE_* */
    int ev_rcvid;              /* the client to deliver the edge pulse to */
    struct sigevent ev;
};

static struct pin pins[NPIN];
static char logbuf[NLOG][LOGLEN];
static unsigned nlog;
static int no_pwm;
static resmgr_connect_funcs_t connect_funcs;
static resmgr_io_funcs_t msg_funcs, fake_funcs;
static iofunc_attr_t msg_attr, fake_attr;
static char text[NLOG * LOGLEN + NPIN * 96];
static size_t textlen;

static int64_t now_ns(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (int64_t)ts.tv_sec * 1000000000LL + ts.tv_nsec;
}

static void logf_(int gpio, const char *fmt, ...)
{
    char what[40];
    va_list ap;
    va_start(ap, fmt);
    vsnprintf(what, sizeof what, fmt, ap);
    va_end(ap);
    snprintf(logbuf[nlog % NLOG], LOGLEN, "%lld gpio %d %s", (long long)now_ns(), gpio, what);
    nlog++;
}

static void edge(int gpio, int old, int new)
{
    struct pin *p = &pins[gpio];
    if (old == new || !p->detect || !p->ev_rcvid) return;
    if ((new && (p->detect & RPI_EVENT_EDGE_RISING)) || (!new && (p->detect & RPI_EVENT_EDGE_FALLING)))
        if (MsgDeliverEvent(p->ev_rcvid, &p->ev) == -1) logf_(gpio, "event delivery failed %d", errno);
}

static int hw_pwm(int gpio) { return gpio == 12 || gpio == 13 || gpio == 18 || gpio == 19; }

static int io_msg(resmgr_context_t *ctp, io_msg_t *msg, RESMGR_OCB_T *ocb)
{
    (void)ocb;
    if (msg->i.mgrid != RPI_GPIO_IOMGR) return ENOSYS;
    if ((size_t)ctp->info.msglen < sizeof(rpi_gpio_msg_t)) return EINVAL;
    rpi_gpio_msg_t *m = (rpi_gpio_msg_t *)msg;
    if (m->gpio >= NPIN) return EINVAL;
    int g = (int)m->gpio;
    struct pin *p = &pins[g];
    p->used = 1;
    switch (msg->i.subtype) {
    case RPI_GPIO_SET_SELECT: {
        unsigned prev = p->func;
        p->func = m->value;
        p->pwm_on = 0;
        if (p->func == RPI_GPIO_FUNC_IN && p->pud == RPI_GPIO_PUD_UP) p->level = 1;
        logf_(g, "select %s", m->value == RPI_GPIO_FUNC_IN ? "in" : m->value == RPI_GPIO_FUNC_OUT ? "out" : "alt");
        m->value = prev;
        break;
    }
    case RPI_GPIO_GET_SELECT:
        m->value = p->func;
        break;
    case RPI_GPIO_PUD:
        p->pud = m->value;
        if (p->func == RPI_GPIO_FUNC_IN) p->level = m->value == RPI_GPIO_PUD_UP;
        logf_(g, "pull %s", m->value == RPI_GPIO_PUD_UP ? "up" : m->value == RPI_GPIO_PUD_DOWN ? "down" : "off");
        break;
    case RPI_GPIO_WRITE:
        if (p->func != RPI_GPIO_FUNC_OUT) return EINVAL;
        logf_(g, "write %u", m->value != 0);
        p->level = m->value != 0;
        break;
    case RPI_GPIO_READ:
        if (p->func != RPI_GPIO_FUNC_IN) return EINVAL;
        m->value = (unsigned)p->level;
        break;
    case RPI_GPIO_ADD_EVENT: {
        if ((size_t)ctp->info.msglen < sizeof(rpi_gpio_event_t)) return EINVAL;
        rpi_gpio_event_t *e = (rpi_gpio_event_t *)msg;
        p->detect = e->detect;
        p->ev = e->event;
        p->ev_rcvid = ctp->rcvid;
        logf_(g, "event %s%s", e->detect & RPI_EVENT_EDGE_RISING ? "rising" : "",
              e->detect & RPI_EVENT_EDGE_FALLING ? " falling" : "");
        break;
    }
    case RPI_GPIO_PWM_SETUP: {
        if ((size_t)ctp->info.msglen < sizeof(rpi_gpio_pwm_t)) return EINVAL;
        rpi_gpio_pwm_t *w = (rpi_gpio_pwm_t *)msg;
        if (no_pwm || !hw_pwm(g) || !w->range || w->range > 4095) return EINVAL;
        p->pwm_hz = w->frequency;
        p->pwm_range = w->range;
        p->pwm_duty = 0;
        p->pwm_on = 1;
        p->func = RPI_GPIO_FUNC_OUT;
        logf_(g, "pwm %u Hz range %u", w->frequency, w->range);
        break;
    }
    case RPI_GPIO_PWM_DUTY:
        if (!p->pwm_on || m->value > p->pwm_range) return EINVAL;
        p->pwm_duty = m->value;
        logf_(g, "duty %u", m->value);
        break;
    default:
        return ENOSYS;
    }
    return _RESMGR_PTR(ctp, m, sizeof *m);
}

static size_t render(void)
{
    size_t o = 0, cap = sizeof text;
#define P(...) do { if (o < cap) o += (size_t)snprintf(text + o, cap - o, __VA_ARGS__); } while (0)
    for (int g = 0; g < NPIN; g++) {
        struct pin *p = &pins[g];
        if (!p->used) continue;
        if (p->pwm_on)
            P("pin %d pwm %u Hz duty %u/%u (%.0f us at that rate)\n", g, p->pwm_hz, p->pwm_duty, p->pwm_range,
              p->pwm_hz ? p->pwm_duty * 1e6 / p->pwm_hz / p->pwm_range : 0.0);
        else
            P("pin %d %s %d\n", g, p->func == RPI_GPIO_FUNC_IN ? "in" : p->func == RPI_GPIO_FUNC_OUT ? "out" : "alt", p->level);
    }
    for (unsigned i = nlog > NLOG ? nlog - NLOG : 0; i < nlog; i++) P("%s\n", logbuf[i % NLOG]);
    return o < cap ? o : cap - 1;
}

static int fake_read(resmgr_context_t *ctp, io_read_t *msg, RESMGR_OCB_T *ocb)
{
    int status = iofunc_read_verify(ctp, msg, ocb, NULL);
    if (status != EOK) return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) return ENOSYS;
    if (ocb->offset == 0) textlen = render();
    size_t off = (size_t)ocb->offset, n = 0;
    if (off < textlen) {
        n = textlen - off;
        if (n > _IO_READ_GET_NBYTES(msg)) n = _IO_READ_GET_NBYTES(msg);
    }
    _IO_SET_READ_NBYTES(ctp, n);
    if (n == 0) return _RESMGR_NPARTS(0);
    SETIOV(ctp->iov, text + off, n);
    ocb->offset += n;
    return _RESMGR_NPARTS(1);
}

static int fake_write(resmgr_context_t *ctp, io_write_t *msg, RESMGR_OCB_T *ocb)
{
    int status = iofunc_write_verify(ctp, msg, ocb, NULL);
    if (status != EOK) return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) return ENOSYS;
    size_t nbytes = _IO_WRITE_GET_NBYTES(msg);
    char buf[256];
    size_t n = nbytes < sizeof buf - 1 ? nbytes : sizeof buf - 1;
    if (resmgr_msgget(ctp, buf, n, sizeof(msg->i)) == -1) return errno;
    buf[n] = 0;
    for (char *save = NULL, *w = strtok_r(buf, "\n \t;", &save); w; w = strtok_r(NULL, "\n \t;", &save)) {
        int g, v;
        if (!strcmp(w, "clear")) { nlog = 0; continue; }
        if (sscanf(w, "%d=%d", &g, &v) != 2 || g < 0 || g >= NPIN) return EINVAL;
        struct pin *p = &pins[g];
        if (p->func != RPI_GPIO_FUNC_IN) return EINVAL;
        int old = p->level;
        p->level = v != 0;
        logf_(g, "input %d", p->level);
        edge(g, old, p->level);
    }
    _IO_SET_WRITE_NBYTES(ctp, nbytes);
    return _RESMGR_NPARTS(0);
}

int main(int argc, char **argv)
{
    no_pwm = argc > 1 && !strcmp(argv[1], "-n");
    dispatch_t *dpp = dispatch_create();
    if (!dpp) { perror("dispatch_create"); return EXIT_FAILURE; }
    resmgr_attr_t rattr;
    memset(&rattr, 0, sizeof rattr);
    rattr.nparts_max = 1;
    rattr.msg_max_size = 2048;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect_funcs, _RESMGR_IO_NFUNCS, &msg_funcs);
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect_funcs, _RESMGR_IO_NFUNCS, &fake_funcs);
    msg_funcs.msg = io_msg;
    fake_funcs.read = fake_read;
    fake_funcs.write = fake_write;
    iofunc_attr_init(&msg_attr, S_IFCHR | 0666, NULL, NULL);
    iofunc_attr_init(&fake_attr, S_IFCHR | 0666, NULL, NULL);
    if (resmgr_attach(dpp, &rattr, "/dev/gpio/msg", _FTYPE_ANY, 0, &connect_funcs, &msg_funcs, &msg_attr) == -1 ||
        resmgr_attach(dpp, &rattr, "/dev/gpio/fake", _FTYPE_ANY, 0, &connect_funcs, &fake_funcs, &fake_attr) == -1) {
        perror("resmgr_attach"); return EXIT_FAILURE;
    }
    printf("fake_rpi_gpio: /dev/gpio/msg and /dev/gpio/fake up%s (a stand-in, not QNX's rpi_gpio)\n",
           no_pwm ? ", PWM refused" : "");
    fflush(stdout);
    dispatch_context_t *ctp = dispatch_context_alloc(dpp);
    if (!ctp) { perror("dispatch_context_alloc"); return EXIT_FAILURE; }
    for (;;) {
        if ((ctp = dispatch_block(ctp)) == NULL) { perror("dispatch_block"); return EXIT_FAILURE; }
        dispatch_handler(ctp);
    }
}
