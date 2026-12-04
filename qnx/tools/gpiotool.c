/* gpiotool: first-boot checks of the Pi 5's GPIO through QNX's rpi_gpio
 * resource manager (/dev/gpio/msg), without lineplant. qnx/pi-check.sh uses it
 * to tell a wiring fault from a fault in our code. Same messages as
 * plant/pi_io.c (QNX's <sys/rpi_gpio.h>, fetched by scripts/fetch-upstream.sh).
 *
 *   gpiotool fn <gpio>                         the pin's function (in, out, alt)
 *   gpiotool out <gpio> <0|1>                  make it an output and set it
 *   gpiotool bump <gpio> <ms>                  output high for <ms>, then low
 *   gpiotool in <gpio> [up|down|off]           make it an input (pull-up by default), print 0 or 1
 *   gpiotool count <gpio> <s>                  count rising edges for <s> seconds (edge pulses), print per second
 *   gpiotool pwm <gpio> <hz> <percent> <s>     mark-space PWM for <s> seconds, then duty 0
 *   gpiotool servo <gpio> <us>...              50 Hz PWM, each pulse width for 0.8 s, then duty 0
 *   gpiotool servopulse <gpio> <us>...         the same, pulses timed by this program
 * Exit status 0 if rpi_gpio accepted every message, 1 if it refused one. */
#include <errno.h>
#include <fcntl.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/neutrino.h>
#include <sys/iomsg.h>
#include <sys/rpi_gpio.h>

static int fd = -1;

static int64_t now_ns(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (int64_t)ts.tv_sec * 1000000000LL + ts.tv_nsec;
}

static void die(const char *what)
{
    fprintf(stderr, "gpiotool: %s: %s\n", what, strerror(errno));
    exit(1);
}

static unsigned gmsg(unsigned subtype, unsigned gpio, unsigned value, int reply, const char *what)
{
    rpi_gpio_msg_t m = { .hdr.type = _IO_MSG, .hdr.subtype = subtype, .hdr.mgrid = RPI_GPIO_IOMGR,
                         .gpio = gpio, .value = value };
    if (MsgSend(fd, &m, sizeof m, reply ? &m : NULL, reply ? sizeof m : 0) == -1) die(what);
    return m.value;
}

static void pwm_setup(unsigned gpio, unsigned hz, unsigned range)
{
    rpi_gpio_pwm_t m = { .hdr.type = _IO_MSG, .hdr.subtype = RPI_GPIO_PWM_SETUP, .hdr.mgrid = RPI_GPIO_IOMGR,
                         .gpio = gpio, .frequency = hz, .range = range, .mode = RPI_PWM_MODE_MS };
    if (MsgSend(fd, &m, sizeof m, NULL, 0) == -1) die("RPI_GPIO_PWM_SETUP");
}

static void sleep_ms(long ms)
{
    struct timespec ts = { ms / 1000, (ms % 1000) * 1000000L };
    nanosleep(&ts, NULL);
}

static unsigned pull(const char *p)
{
    if (!p || !strcmp(p, "up")) return RPI_GPIO_PUD_UP;
    if (!strcmp(p, "down")) return RPI_GPIO_PUD_DOWN;
    return RPI_GPIO_PUD_OFF;
}

static const char *fn_name(unsigned f)
{
    static char b[24];
    if (f == RPI_GPIO_FUNC_IN) return "in";
    if (f == RPI_GPIO_FUNC_OUT) return "out";
    snprintf(b, sizeof b, "alt (%u)", f);
    return b;
}

static int count(unsigned gpio, int secs)
{
    gmsg(RPI_GPIO_SET_SELECT, gpio, RPI_GPIO_FUNC_IN, 0, "RPI_GPIO_SET_SELECT in");
    gmsg(RPI_GPIO_PUD, gpio, RPI_GPIO_PUD_UP, 0, "RPI_GPIO_PUD");
    int chid = ChannelCreate(_NTO_CHF_PRIVATE);
    int coid = ConnectAttach(0, 0, chid, _NTO_SIDE_CHANNEL, 0);
    if (chid == -1 || coid == -1) die("channel");
    rpi_gpio_event_t m = { .hdr.type = _IO_MSG, .hdr.subtype = RPI_GPIO_ADD_EVENT, .hdr.mgrid = RPI_GPIO_IOMGR,
                           .gpio = gpio, .detect = RPI_EVENT_EDGE_RISING, .match = 1 };
    SIGEV_PULSE_INIT(&m.event, coid, 62, _PULSE_CODE_MINAVAIL, 1);
    if (MsgRegisterEvent(&m.event, fd) == -1) die("MsgRegisterEvent");
    if (MsgSend(fd, &m, sizeof m, NULL, 0) == -1) die("RPI_GPIO_ADD_EVENT");
    /* a 1 s timer pulse on the same channel marks each second */
    struct sigevent tev;
    SIGEV_PULSE_INIT(&tev, coid, 62, _PULSE_CODE_MINAVAIL + 1, 0);
    timer_t tid;
    if (timer_create(CLOCK_MONOTONIC, &tev, &tid) == -1) die("timer_create");
    struct itimerspec its = { .it_value = { 1, 0 }, .it_interval = { 1, 0 } };
    timer_settime(tid, 0, &its, NULL);
    unsigned long total = 0, sec = 0, max = 0;
    printf("counting rising edges on GPIO %u for %d s\n", gpio, secs);
    fflush(stdout);
    for (int s = 0; s < secs;) {
        struct _pulse p;
        if (MsgReceivePulse(chid, &p, sizeof p, NULL) == -1) continue;
        if (p.code == _PULSE_CODE_MINAVAIL) { total++; sec++; continue; }
        if (p.code != _PULSE_CODE_MINAVAIL + 1) continue;
        s++;
        if (sec > max) max = sec;
        printf("  %2d s: %lu edges\n", s, sec);
        fflush(stdout);
        sec = 0;
    }
    printf("total %lu rising edges in %d s; busiest second %lu edges/s\n", total, secs, max);
    return 0;
}

static void servo(unsigned gpio, int n, char **us, int own_pulses)
{
    const unsigned hz = 50, range = 4000;
    if (!own_pulses) pwm_setup(gpio, hz, range);
    else gmsg(RPI_GPIO_SET_SELECT, gpio, RPI_GPIO_FUNC_OUT, 0, "RPI_GPIO_SET_SELECT out");
    for (int i = 0; i < n; i++) {
        int w = atoi(us[i]);
        if (w < 400 || w > 2600) { fprintf(stderr, "gpiotool: %d us is outside 400..2600\n", w); exit(2); }
        printf("  servo pulse %d us\n", w);
        fflush(stdout);
        if (!own_pulses) {
            gmsg(RPI_GPIO_PWM_DUTY, gpio, (unsigned)lround((double)w * hz * range / 1e6), 0, "RPI_GPIO_PWM_DUTY");
            sleep_ms(800);
            continue;
        }
        /* our own pulses: high for w us every 20 ms, timed on CLOCK_MONOTONIC */
        for (int k = 0; k < 40; k++) {
            int64_t t0 = now_ns();
            gmsg(RPI_GPIO_WRITE, gpio, 1, 0, "RPI_GPIO_WRITE");
            while (now_ns() - t0 < (int64_t)w * 1000) { }
            gmsg(RPI_GPIO_WRITE, gpio, 0, 0, "RPI_GPIO_WRITE");
            while (now_ns() - t0 < 20000000LL) sleep_ms(1);
        }
    }
    if (!own_pulses) gmsg(RPI_GPIO_PWM_DUTY, gpio, 0, 0, "RPI_GPIO_PWM_DUTY 0");
}

int main(int argc, char **argv)
{
    if (argc < 3) {
        fprintf(stderr, "usage: gpiotool fn|out|bump|in|count|pwm|servo|servopulse <gpio> [args]\n");
        return 2;
    }
    const char *cmd = argv[1];
    unsigned gpio = (unsigned)atoi(argv[2]);
    if (gpio >= RPI_GPIO_NUM) { fprintf(stderr, "gpiotool: GPIO %u: 0..%d only\n", gpio, RPI_GPIO_NUM - 1); return 2; }
    fd = open("/dev/gpio/msg", O_RDWR);
    if (fd == -1) die("open /dev/gpio/msg");

    if (!strcmp(cmd, "fn")) {
        printf("GPIO %u: %s\n", gpio, fn_name(gmsg(RPI_GPIO_GET_SELECT, gpio, 0, 1, "RPI_GPIO_GET_SELECT")));
    } else if (!strcmp(cmd, "out") && argc > 3) {
        gmsg(RPI_GPIO_SET_SELECT, gpio, RPI_GPIO_FUNC_OUT, 0, "RPI_GPIO_SET_SELECT out");
        gmsg(RPI_GPIO_WRITE, gpio, atoi(argv[3]) != 0, 0, "RPI_GPIO_WRITE");
        printf("GPIO %u: output %d\n", gpio, atoi(argv[3]) != 0);
    } else if (!strcmp(cmd, "bump") && argc > 3) {
        gmsg(RPI_GPIO_SET_SELECT, gpio, RPI_GPIO_FUNC_OUT, 0, "RPI_GPIO_SET_SELECT out");
        gmsg(RPI_GPIO_WRITE, gpio, 1, 0, "RPI_GPIO_WRITE 1");
        sleep_ms(atol(argv[3]));
        gmsg(RPI_GPIO_WRITE, gpio, 0, 0, "RPI_GPIO_WRITE 0");
        printf("GPIO %u: high for %s ms, now low\n", gpio, argv[3]);
    } else if (!strcmp(cmd, "in")) {
        gmsg(RPI_GPIO_SET_SELECT, gpio, RPI_GPIO_FUNC_IN, 0, "RPI_GPIO_SET_SELECT in");
        gmsg(RPI_GPIO_PUD, gpio, pull(argc > 3 ? argv[3] : NULL), 0, "RPI_GPIO_PUD");
        sleep_ms(5);
        printf("%u\n", gmsg(RPI_GPIO_READ, gpio, 1, 1, "RPI_GPIO_READ") != 0);
    } else if (!strcmp(cmd, "count") && argc > 3) {
        return count(gpio, atoi(argv[3]));
    } else if (!strcmp(cmd, "pwm") && argc > 5) {
        pwm_setup(gpio, (unsigned)atoi(argv[3]), 1000);
        gmsg(RPI_GPIO_PWM_DUTY, gpio, (unsigned)lround(atof(argv[4]) * 10), 0, "RPI_GPIO_PWM_DUTY");
        printf("GPIO %u: PWM %s Hz at %s %% for %s s\n", gpio, argv[3], argv[4], argv[5]);
        fflush(stdout);
        sleep_ms(atol(argv[5]) * 1000);
        gmsg(RPI_GPIO_PWM_DUTY, gpio, 0, 0, "RPI_GPIO_PWM_DUTY 0");
    } else if ((!strcmp(cmd, "servo") || !strcmp(cmd, "servopulse")) && argc > 3) {
        servo(gpio, argc - 3, &argv[3], !strcmp(cmd, "servopulse"));
    } else {
        fprintf(stderr, "gpiotool: unknown command or missing arguments\n");
        return 2;
    }
    close(fd);   /* rpi_gpio drops this connection's events (and, [unverified], zeroes its PWM) */
    return 0;
}
