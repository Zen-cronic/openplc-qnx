/* lineplant: the conveyor's I/O owner, and in simulation its physics.
 *
 * Tick thread (SCHED_FIFO 60, 1 ms timer pulse): applies the outputs the PLC
 * last wrote (or holds them safe while the supervisor's latch is set or no PLC
 * is running; during a program change it holds their last values), moves the belt and the boxes, derives the encoder count and the
 * two break-beams, measures each gate firing against the encoder, and judges
 * each box at the gate.
 *
 * Main thread: the /dev/plc resource manager, a text view of the I/O image:
 *   cat /dev/plc                         inputs, outputs and line state in plain names
 *   echo box > /dev/plc                  place a box just upstream of the arrival beam
 *   echo slowdown=1 > /dev/plc           every box slows the belt at slow_at_mm (repeatable load)
 *   echo start > /dev/plc                operator Start after a runtime restart
 *   echo speed=<mm/s>|run=1|0|clear > /dev/plc
 *   echo stall=<ms> > /dev/plc           test: the PLC's next scan runs away for <ms>
 *   echo hold=<ms> > /dev/plc            hold the outputs for a program change (at most <ms>)
 * QNX message passing runs each handler at the sender's priority, so a shell's
 * cat never delays the tick or the PLC scan.
 *
 * On the Pi the physics goes away: the tick reads the encoder and the beams
 * from GPIO and drives the motor PWM and the gate servo. The measurement
 * (encoder latched at the gate command and at the gate beam) stays the same.
 *
 * usage: lineplant [-c config/line.conf] */
#include "line.h"
#include <math.h>
#include <sys/iofunc.h>   /* before dispatch.h: sets RESMGR_OCB_T */
#include <sys/dispatch.h>
#include <sys/neutrino.h>

#define TICK_PRIO 60
#define SPEED_WIN 100   /* ms of encoder history for the speed estimate */

static struct line_state *s;
static pthread_mutex_t mx = PTHREAD_MUTEX_INITIALIZER;

static void set_sched(int policy, int prio)
{
    struct sched_param sp = { .sched_priority = prio };
    int rc = pthread_setschedparam(pthread_self(), policy, &sp);
    if (rc) fprintf(stderr, "lineplant: pthread_setschedparam(%d): %s\n", prio, strerror(rc));
}

static struct line_box *add_box(void)
{
    struct line_box *b = &s->boxes[s->box_seq % LINE_NBOX];
    *b = (struct line_box){ .id = (int32_t)++s->next_box_id, .result = BOX_PENDING, .on_belt = 1,
                            .pos_mm = s->cfg.box_start_mm };
    snprintf(b->program, sizeof b->program, "%s", s->program);
    s->box_seq++;
    return b;
}

/* The box the gate is acting for: the pending one furthest along. */
static struct line_box *handled_box(void)
{
    struct line_box *best = NULL;
    for (int i = 0; i < LINE_NBOX; i++) {
        struct line_box *b = &s->boxes[i];
        if (!b->id || !b->on_belt || b->result != BOX_PENDING) continue;
        if (b->pos_mm > s->cfg.sensor_to_gate_mm + s->cfg.divert_window_mm) continue;
        if (!best || b->pos_mm > best->pos_mm) best = b;
    }
    return best;
}

/* Where the gate fired relative to the gate beam, from encoder counts only:
 * travel between the gate command and the box breaking the beam. The same on
 * the Pi as in simulation (no simulated truth is used). */
static void measured(struct line_box *b)
{
    double off = (double)(int32_t)(b->enc_fire - b->enc_beam) * s->cfg.mm_per_count;
    b->fired_at_mm = (float)(s->cfg.sensor_to_gate_mm + off);
    s->gate_fired_at_mm = b->fired_at_mm;
    s->gate_fired_valid = 1;
    printf("plant: box %d gate fired at %.1f mm by encoder (%+.1f mm vs the gate beam), true position %.1f mm\n",
           b->id, b->fired_at_mm, off, b->truth_at_mm);
    fflush(stdout);
}

static void tick(double dt, int64_t t)
{
    const struct line_cfg *c = &s->cfg;
    const double G = c->sensor_to_gate_mm, W = c->divert_window_mm, L = c->box_len_mm;
    static int64_t gate_cmd_since;
    static int prev_cmd, prev_eff;
    static uint32_t enc_hist[SPEED_WIN];
    static unsigned nh;

    /* program change: hold the outputs at their last values while the runtime
     * is stopped for the swap. The new program's first scan ends the hold. A
     * supervisor latch, a runtime fault or the time limit ends it with the
     * outputs safe. */
    if (s->hold_req) {
        if (s->safe_latch || s->plc_state == PLC_FAULT) {
            s->hold_req = 0;
            line_event(s, "plant", "Program change interrupted. Outputs safe.");
        } else if (!s->hold_seen_stop) {
            if (s->plc_state != PLC_RUNNING) s->hold_seen_stop = 1;
            else s->hold_last_scan_ns = s->plc_last_scan_ns;
        } else if (s->plc_state == PLC_RUNNING && s->plc_last_scan_ns > s->hold_last_scan_ns + 1000000LL &&
                   s->plc_scans > 0) {
            s->hold_req = 0;
            s->swaps++;
            s->swap_pause_us = (uint32_t)((s->plc_last_scan_ns - s->hold_last_scan_ns) / 1000);
            line_event(s, "plant", "Program changed. Scan paused %.0f ms, outputs held, belt kept moving.",
                       s->swap_pause_us / 1000.0);
        }
        if (s->hold_req && t > s->hold_until_ns) {
            s->hold_req = 0;
            line_event(s, "plant", "Program change took too long. Outputs safe.");
        }
    }

    /* outputs: the PLC's command only while it runs and the supervisor allows
     * it, or the held values during a program change */
    int holding = s->hold_req;
    int plc_ok = !holding && s->plc_state == PLC_RUNNING && !s->safe_latch;
    int motor = plc_ok ? s->plc_motor_cmd : holding ? s->hold_motor : 0;
    int gate = plc_ok ? s->plc_gate_cmd : holding ? s->hold_gate : 0;
    s->motor_out = motor;
    s->gate_out = gate;
    if (gate && !prev_cmd) gate_cmd_since = t;
    prev_cmd = gate;
    int gate_eff = gate && (t - gate_cmd_since) >= (int64_t)(c->gate_swing_ms * 1e6);

    /* belt speed: nominal, or the simulated load while a box sits between the
     * slowdown point and the gate */
    double v_set = s->belt_speed_set;
    if (s->slowdown && c->slow_at_mm > 0)
        for (int i = 0; i < LINE_NBOX; i++) {
            struct line_box *b = &s->boxes[i];
            if (b->id && b->on_belt && b->result == BOX_PENDING && b->pos_mm >= c->slow_at_mm && b->pos_mm <= G + W)
                v_set = c->slow_speed_mm_s;
        }
    double v = motor ? v_set : 0;
    double dx = v * dt;
    s->belt_pos_mm += dx;
    s->encoder = (uint32_t)llround(s->belt_pos_mm / c->mm_per_count);
    enc_hist[nh++ % SPEED_WIN] = s->encoder;
    if (nh >= SPEED_WIN)
        s->speed_mm_s = (uint32_t)(s->encoder - enc_hist[nh % SPEED_WIN]) * c->mm_per_count * (1000.0 / (SPEED_WIN - 1));

    int arrival = 0, gate_beam = 0;
    for (int i = 0; i < LINE_NBOX; i++) {
        struct line_box *b = &s->boxes[i];
        if (!b->id || !b->on_belt) continue;
        b->pos_mm += dx;
        if (b->pos_mm >= 0 && b->pos_mm <= L) arrival = 1;
        if (b->pos_mm >= G && b->pos_mm <= G + L) gate_beam = 1;
        if (b->pos_mm >= G && !b->has_beam) {
            /* the gate beam sees this box: latch the encoder */
            b->has_beam = 1;
            b->enc_beam = s->encoder;
            if (b->has_fire) measured(b);
        }
    }
    s->arrival = arrival;
    s->gate_beam = gate_beam;

    /* gate fires: record where the box it is acting for actually is */
    if (gate_eff && !prev_eff) {
        struct line_box *b = handled_box();
        if (b) {
            b->gate_fired = 1;
            b->has_fire = 1;
            b->enc_fire = s->encoder;
            b->truth_at_mm = (float)b->pos_mm;
            snprintf(b->program, sizeof b->program, "%s", s->program);
            if (b->has_beam) measured(b);
            line_event(s, "plant", "Gate opened for box %d", b->id);
        } else {
            line_event(s, "plant", "Gate fired with no box in reach");
        }
    }
    prev_eff = gate_eff;

    /* judge each box at the gate */
    for (int i = 0; i < LINE_NBOX; i++) {
        struct line_box *b = &s->boxes[i];
        if (!b->id || !b->on_belt) continue;
        if (b->result == BOX_PENDING) {
            if (gate_eff && b->pos_mm >= G && b->pos_mm <= G + W) {
                b->result = BOX_DIVERTED;
                b->on_belt = 0;
                if (b->has_fire && b->has_beam)
                    line_event(s, "plant", "Box %d diverted. Gate on target (%+.0f mm).", b->id, b->fired_at_mm - G);
                else
                    line_event(s, "plant", "Box %d diverted.", b->id);
            } else if (b->pos_mm > G + W) {
                if (b->gate_fired) {
                    double err = b->fired_at_mm - G;
                    b->result = BOX_MISSED;
                    line_event(s, "plant", "Box %d missed. Gate opened %.0f mm %s.", b->id, fabs(err),
                               err < 0 ? "early" : "late");
                } else {
                    b->result = BOX_PASSED;
                    line_event(s, "plant", "Box %d passed the gate", b->id);
                }
            }
        }
        if (b->on_belt && b->pos_mm > c->belt_len_mm) b->on_belt = 0;
    }
    s->t_ns = t;
}

static void *tick_thread(void *arg)
{
    (void)arg;
    int chid = ChannelCreate(_NTO_CHF_PRIVATE);
    int coid = ConnectAttach(0, 0, chid, _NTO_SIDE_CHANNEL, 0);
    struct sigevent ev;
    SIGEV_PULSE_INIT(&ev, coid, TICK_PRIO, 1, 0);
    timer_t tid;
    if (timer_create(CLOCK_MONOTONIC, &ev, &tid) == -1) { perror("timer_create"); exit(1); }
    struct itimerspec its = { .it_value = { 0, 1000000 }, .it_interval = { 0, 1000000 } };
    timer_settime(tid, 0, &its, NULL);
    int64_t last = line_now_ns();
    struct _pulse p;
    for (;;) {
        if (MsgReceivePulse(chid, &p, sizeof p, NULL) == -1) continue;
        int64_t t = line_now_ns();
        pthread_mutex_lock(&mx);
        tick((t - last) / 1e9, t);
        pthread_mutex_unlock(&mx);
        last = t;
    }
    return NULL;
}

/* /dev/plc */

static resmgr_connect_funcs_t connect_funcs;
static resmgr_io_funcs_t io_funcs;
static iofunc_attr_t attr;
static char text[2048];
static size_t textlen;

static size_t render(char *b, size_t cap)
{
    size_t o = 0;
#define P(...) do { if (o < cap) o += (size_t)snprintf(b + o, cap - o, __VA_ARGS__); } while (0)
    pthread_mutex_lock(&mx);
    P("arrival beam    %s\n", s->arrival ? "blocked" : "clear");
    P("gate beam       %s\n", s->gate_beam ? "blocked" : "clear");
    P("run switch      %s\n", s->run_switch ? "on" : "off");
    P("encoder         %u counts (%.1f mm)\n", s->encoder, s->belt_pos_mm);
    P("belt motor      %s\n", s->motor_out ? "on" : "off");
    P("belt speed      %.0f mm/s\n", s->speed_mm_s);
    P("gate            %s\n", s->gate_out ? "divert" : "home");
    if (s->gate_fired_valid) P("gate fired at   %.0f mm (gate at %.0f mm)\n", s->gate_fired_at_mm, s->cfg.sensor_to_gate_mm);
    P("slowdown        %s\n", s->slowdown ? "on" : "off");
    P("plc             %s%s%s\n", plc_state_name(s->plc_state), s->program[0] ? ", program " : "", s->program);
    P("supervisor      %s%s\n", sup_state_name(s->sup_state), s->safe_latch ? ", outputs held safe" : "");
    P("restarts        %u\n", s->restarts);
    if (s->hold_req) P("program change  in progress, outputs held\n");
    else if (s->swaps) P("program change  last: scan paused %.0f ms, outputs held\n", s->swap_pause_us / 1000.0);
    for (unsigned i = s->box_seq > LINE_NBOX ? s->box_seq - LINE_NBOX : 0; i < s->box_seq; i++) {
        struct line_box *x = &s->boxes[i % LINE_NBOX];
        P("box %-3d         %s at %.0f mm\n", x->id, box_result_name(x->result), x->pos_mm);
    }
    pthread_mutex_unlock(&mx);
    return o < cap ? o : cap - 1;
}

static int command(char *k)
{
    char *v = strchr(k, '=');
    if (v) *v++ = 0;
    int iv = v ? atoi(v) : 0;
    int rc = EOK;
    pthread_mutex_lock(&mx);
    if (!strcmp(k, "box")) {
        struct line_box *b = add_box();
        pthread_mutex_unlock(&mx);
        line_event(s, "plant", "Box %d placed on the belt", b->id);
        return EOK;
    }
    if (!strcmp(k, "slowdown") && v) s->slowdown = iv != 0;
    else if (!strcmp(k, "speed") && v && iv > 0) s->belt_speed_set = iv;
    else if (!strcmp(k, "run") && v) s->run_switch = iv != 0;
    else if (!strcmp(k, "start")) s->start_req = 1;
    else if (!strcmp(k, "stall") && iv > 0) s->stall_ms = iv;
    else if (!strcmp(k, "hold") && v) {
        /* hold=<ms>: hold the outputs for a program change, at most <ms>; hold=0 cancels */
        if (iv > 0 && s->plc_state == PLC_RUNNING && !s->safe_latch) {
            s->hold_motor = s->motor_out;
            s->hold_gate = s->gate_out;
            s->hold_seen_stop = 0;
            s->hold_last_scan_ns = s->plc_last_scan_ns;
            s->hold_t0_ns = line_now_ns();
            s->hold_until_ns = s->hold_t0_ns + (int64_t)iv * 1000000LL;
            s->hold_req = 1;
        } else if (iv > 0) rc = EBUSY;
        else s->hold_req = 0;
    }
    else if (!strcmp(k, "clear")) {
        memset(s->boxes, 0, sizeof s->boxes);
        s->box_seq = 0;
        s->gate_fired_valid = 0;
    } else rc = EINVAL;
    pthread_mutex_unlock(&mx);
    if (rc == EOK && !strcmp(k, "start")) line_event(s, "plant", "Start pressed");
    return rc;
}

static int io_read(resmgr_context_t *ctp, io_read_t *msg, RESMGR_OCB_T *ocb)
{
    int status = iofunc_read_verify(ctp, msg, ocb, NULL);
    if (status != EOK) return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) return ENOSYS;
    if (ocb->offset == 0) textlen = render(text, sizeof text);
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

static int io_write(resmgr_context_t *ctp, io_write_t *msg, RESMGR_OCB_T *ocb)
{
    int status = iofunc_write_verify(ctp, msg, ocb, NULL);
    if (status != EOK) return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) return ENOSYS;
    size_t nbytes = _IO_WRITE_GET_NBYTES(msg);
    char buf[512];
    size_t n = nbytes < sizeof buf - 1 ? nbytes : sizeof buf - 1;
    if (resmgr_msgget(ctp, buf, n, sizeof(msg->i)) == -1) return errno;
    buf[n] = 0;
    int rc = EOK;
    for (char *save = NULL, *w = strtok_r(buf, "\n \t;", &save); w; w = strtok_r(NULL, "\n \t;", &save))
        if (command(w) != EOK) rc = EINVAL;
    if (rc != EOK) return rc;
    _IO_SET_WRITE_NBYTES(ctp, nbytes);
    return _RESMGR_NPARTS(0);
}

int main(int argc, char **argv)
{
    const char *cfg = "config/line.conf";
    for (int i = 1; i + 1 < argc; i += 2)
        if (!strcmp(argv[i], "-c")) cfg = argv[i + 1];
    s = line_map(1);
    if (!s) return 1;
    line_cfg_load(&s->cfg, cfg);
    s->belt_speed_set = s->cfg.belt_speed_mm_s;
    s->run_switch = 1;
    s->plc_state = PLC_STOPPED;

    dispatch_t *dpp = dispatch_create();
    resmgr_attr_t rattr;
    memset(&rattr, 0, sizeof rattr);
    rattr.nparts_max = 1;
    rattr.msg_max_size = 2048;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect_funcs, _RESMGR_IO_NFUNCS, &io_funcs);
    io_funcs.read = io_read;
    io_funcs.write = io_write;
    iofunc_attr_init(&attr, S_IFCHR | 0666, NULL, NULL);
    if (resmgr_attach(dpp, &rattr, LINE_DEV, _FTYPE_ANY, 0, &connect_funcs, &io_funcs, &attr) == -1) {
        perror("resmgr_attach " LINE_DEV);
        return 1;
    }

    pthread_attr_t pa;
    pthread_attr_init(&pa);
    pthread_attr_setinheritsched(&pa, PTHREAD_EXPLICIT_SCHED);
    pthread_attr_setschedpolicy(&pa, SCHED_FIFO);
    struct sched_param sp = { .sched_priority = TICK_PRIO };
    pthread_attr_setschedparam(&pa, &sp);
    pthread_t th;
    int rc = pthread_create(&th, &pa, tick_thread, NULL);
    if (rc) { fprintf(stderr, "lineplant: tick thread: %s\n", strerror(rc)); return 1; }
    set_sched(SCHED_RR, 10);

    line_event(s, "plant", "Line up: gate at %.0f mm, belt %.0f mm/s, %.3f mm/count",
               s->cfg.sensor_to_gate_mm, s->cfg.belt_speed_mm_s, s->cfg.mm_per_count);
    dispatch_context_t *ctp = dispatch_context_alloc(dpp);
    for (;;) {
        if ((ctp = dispatch_block(ctp)) == NULL) { perror("dispatch_block"); return 1; }
        dispatch_handler(ctp);
    }
}
