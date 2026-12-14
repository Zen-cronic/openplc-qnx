/* lineplant: the conveyor's I/O owner, and in simulation its physics.
 *
 * Tick thread (SCHED_FIFO 60, 1 ms timer pulse): applies the outputs the PLC
 * last wrote (or holds them safe while the supervisor's latch is set or no PLC
 * is running; during a program change it holds their last values), moves the belt and the boxes, derives the encoder count and the
 * two break-beams, measures each gate firing against the encoder, and judges
 * each box at the gate.
 *
 * Main thread (SCHED_FIFO 49): the /dev/plc resource manager. The OpenPLC
 * runtime's conveyor plugin claims the outputs and swaps its I/O with two
 * devctl() messages per scan (include/plcdev.h). When the owner's connection
 * closes, for any reason including kill -9, io_close_ocb puts the outputs in
 * their safe state: no supervisor involved. People get a text view:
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
 * plant = pi (config/line.conf, or PLANT=pi) swaps the physics for the
 * Raspberry Pi 5's pins (plant/pi_io.c): the tick drives the motor PWM and the
 * gate servo, reads the encoder count and the two beams, and tracks each box
 * from the arrival beam by encoder travel. The measurement (encoder latched at
 * the gate command and at the gate beam) stays the same. When the runtime's
 * connection closes, io_close writes motor off and gate home to the pins
 * itself, before it replies; it does not wait for the next tick.
 * plant = bench (the bench rig) keeps the simulated belt and boxes and drives
 * the Pi's real outputs: the motor output lights an LED, the gate output drives
 * the servo, and io_close writes them safe the same way. A real arrival-beam
 * break starts a simulated box at the arrival beam (echo box works too); a real
 * gate-beam break is logged only.
 * Maintenance, only while no runtime is connected (qnx/calibrate.sh):
 *   echo jog=<ms> > /dev/plc             run the belt for <ms>
 *   echo swing=<ms> > /dev/plc           swing the gate out for <ms>
 *
 * usage: lineplant [-c config/line.conf] */
#include "line.h"
#include "plcdev.h"
#include "pi_io.h"
#include <signal.h>
#include <math.h>
#include <pwd.h>
struct plc_ocb;
#define IOFUNC_OCB_T struct plc_ocb
#include <sys/iofunc.h>   /* after IOFUNC_OCB_T, before dispatch.h: sets RESMGR_OCB_T */
#include <sys/dispatch.h>
#include <sys/neutrino.h>
#include "secpol_attach.h" /* QNX_SECPOL=1: /dev/plc attached through the security policy */
/* One open of /dev/plc. The owner is tracked by this pointer, not by pid:
 * io_close_ocb runs once per OCB, when the last fd sharing it closes. */
struct plc_ocb {
    iofunc_ocb_t hdr;     /* must be first */
    pid_t pid;            /* the opener, saved at open (io_close_ocb has no client to ask) */
};

#define TICK_PRIO 60
#define RESMGR_PRIO 49    /* its own priority; QNX serves each message at the sender's (FACTS F28) */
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

/* The gate beam saw this box: latch the encoder, and the box's travel from the
 * arrival beam (qnx/calibrate.sh reads it as the sensor-to-gate distance). */
static void at_gate_beam(struct line_box *b, uint32_t enc)
{
    b->has_beam = 1;
    b->enc_beam = enc;
    if (b->has_arrival) s->beam_to_beam_mm = (float)((uint32_t)(enc - b->enc_arrival) * s->cfg.mm_per_count);
    if (b->has_fire) measured(b);
}

/* plant = sim: move the belt and the boxes; the beams follow the boxes. */
static void sim_tick(int motor, int slow, double dt)
{
    const struct line_cfg *c = &s->cfg;
    const double G = c->sensor_to_gate_mm, L = c->box_len_mm;
    double v = motor ? (slow ? c->slow_speed_mm_s : s->belt_speed_set) : 0;
    double dx = v * dt;
    s->belt_pos_mm += dx;
    s->encoder = (uint32_t)llround(s->belt_pos_mm / c->mm_per_count);
    int arrival = 0, gate_beam = 0;
    for (int i = 0; i < LINE_NBOX; i++) {
        struct line_box *b = &s->boxes[i];
        if (!b->id || !b->on_belt) continue;
        b->pos_mm += dx;
        if (b->pos_mm >= 0 && b->pos_mm <= L) arrival = 1;
        if (b->pos_mm >= G && b->pos_mm <= G + L) gate_beam = 1;
        if (b->pos_mm >= 0 && !b->has_arrival) { b->has_arrival = 1; b->enc_arrival = s->encoder; }
        if (b->pos_mm >= G && !b->has_beam) at_gate_beam(b, s->encoder);
    }
    s->arrival = arrival;
    s->gate_beam = gate_beam;
}

/* The pending box the gate beam is waiting for: the one furthest along that
 * has not reached it yet. */
static struct line_box *beam_box(void)
{
    struct line_box *best = NULL;
    for (int i = 0; i < LINE_NBOX; i++) {
        struct line_box *b = &s->boxes[i];
        if (!b->id || !b->on_belt || b->result != BOX_PENDING || b->has_beam) continue;
        if (!best || b->pos_mm > best->pos_mm) best = b;
    }
    return best;
}

/* plant = pi: write the outputs to the pins, then read the encoder and the
 * beams. A box starts being tracked when it blocks the arrival beam, and moves
 * by encoder travel from there. */
static void pi_tick(int motor, int gate, int slow, int64_t t)
{
    const struct line_cfg *c = &s->cfg;
    static int started;
    static uint32_t seen_arrival, seen_gate;
    double duty = slow ? c->slow_duty_pct
                       : c->motor_duty_pct * (c->belt_speed_mm_s > 0 ? s->belt_speed_set / c->belt_speed_mm_s : 1);
    s->duty_pct = motor ? duty : 0;
    s->gpio_errors += (uint32_t)pi_io_outputs(motor, duty, gate);

    struct pi_inputs in;
    pi_io_inputs(&in);
    if (!started) { started = 1; seen_arrival = in.arrival_edges; seen_gate = in.gate_edges; s->encoder = in.encoder; }
    double dx = (uint32_t)(in.encoder - s->encoder) * c->mm_per_count;
    s->encoder = in.encoder;
    s->belt_pos_mm = in.encoder * c->mm_per_count;
    for (int i = 0; i < LINE_NBOX; i++) {
        struct line_box *b = &s->boxes[i];
        if (b->id && b->on_belt) b->pos_mm += dx;
    }
    if (in.arrival_edges - seen_arrival > 4) seen_arrival = in.arrival_edges - 1;
    while (seen_arrival != in.arrival_edges) {
        seen_arrival++;
        struct line_box *b = add_box();
        b->has_arrival = 1;
        b->enc_arrival = in.enc_at_arrival;
        b->pos_mm = (uint32_t)(in.encoder - in.enc_at_arrival) * c->mm_per_count;
        line_event(s, "plant", "Box %d at the arrival beam", b->id);
    }
    if (seen_gate != in.gate_edges) {
        seen_gate = in.gate_edges;
        /* the gate beam went blocked: the paddle of a maintenance swing (its
         * swing time), or the next tracked box */
        struct line_box *b = beam_box();
        if (s->swing_cmd_ns && in.gate_edge_ns > s->swing_cmd_ns && in.gate_edge_ns - s->swing_cmd_ns < 1000000000LL &&
            t < s->swing_until_ns + 500000000LL) {
            s->swing_ms = (float)((in.gate_edge_ns - s->swing_cmd_ns) / 1e6);
            s->swing_cmd_ns = 0;
            line_event(s, "plant", "Gate swing: %.0f ms from the command to the gate beam", s->swing_ms);
        } else if (b) {
            at_gate_beam(b, in.enc_at_gate);
        } else {
            line_event(s, "plant", "Gate beam blocked with no box tracked");
        }
    }
    s->arrival = in.arrival;
    s->gate_beam = in.gate_beam;
}

/* plant = bench: the belt, the encoder and the boxes are simulated exactly as in
 * sim_tick; the outputs and the beams are the Pi's real pins. The motor output
 * lights the LED, the gate output drives the servo. A real arrival-beam break
 * starts a simulated box at the arrival beam; a real gate-beam break is logged
 * and moves nothing. The PLC sees the simulated beams, so the rungs act on the
 * same box the simulated belt carries. */
static void bench_tick(int motor, int gate, int slow, double dt, int64_t t)
{
    const struct line_cfg *c = &s->cfg;
    static int started;
    static uint32_t seen_arrival, seen_gate;
    static int64_t last_arrival_ns, last_gate_ns;
    const int64_t holdoff = (int64_t)c->beam_holdoff_ms * 1000000LL;
    s->duty_pct = motor ? 100 : 0;
    s->gpio_errors += (uint32_t)pi_io_outputs(motor, 100, gate);

    struct pi_inputs in;
    pi_io_inputs(&in);
    if (!started) { started = 1; seen_arrival = in.arrival_edges; seen_gate = in.gate_edges; }
    /* several breaks inside one tick, or a hand that bounces in the beam within
     * beam_holdoff_ms, start one box */
    if (seen_arrival != in.arrival_edges) {
        seen_arrival = in.arrival_edges;
        if (!last_arrival_ns || t - last_arrival_ns >= holdoff) {
            last_arrival_ns = t;
            struct line_box *b = add_box();
            b->pos_mm = 0;
            s->real_arrival_breaks++;
            line_event(s, "plant", "Box %d started by the real arrival beam", b->id);
        }
    }
    if (seen_gate != in.gate_edges) {
        seen_gate = in.gate_edges;
        if (!last_gate_ns || t - last_gate_ns >= holdoff) {
            last_gate_ns = t;
            s->real_gate_breaks++;
            line_event(s, "plant", "Real gate beam broken (logged only)");
        }
    }
    s->real_arrival = in.arrival;
    s->real_gate = in.gate_beam;
    sim_tick(motor, slow, dt);
}

static void tick(double dt, int64_t t)
{
    const struct line_cfg *c = &s->cfg;
    const double G = c->sensor_to_gate_mm, W = c->divert_window_mm;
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
     * it, or the held values during a program change. With no runtime
     * connected and nothing latched safe, a maintenance jog or swing. */
    int holding = s->hold_req;
    int plc_ok = !holding && s->plc_state == PLC_RUNNING && !s->safe_latch;
    int maint = !plc_ok && !holding && !s->io_owner_pid && !s->safe_latch;
    int motor = plc_ok ? s->plc_motor_cmd : holding ? s->hold_motor : maint && t < s->jog_until_ns;
    int gate = plc_ok ? s->plc_gate_cmd : holding ? s->hold_gate : maint && t < s->swing_until_ns;
    s->motor_out = motor;
    s->gate_out = gate;
    if (gate && !prev_cmd) {
        gate_cmd_since = t;
        if (maint) s->swing_cmd_ns = t;
    }
    prev_cmd = gate;
    int gate_eff = gate && (t - gate_cmd_since) >= (int64_t)(c->gate_swing_ms * 1e6);

    /* belt speed: nominal, or slowed while a box sits between the slowdown
     * point and the gate (simulated load; on the Pi, a lower PWM duty) */
    int slow = 0;
    if (s->slowdown && c->slow_at_mm > 0)
        for (int i = 0; i < LINE_NBOX; i++) {
            struct line_box *b = &s->boxes[i];
            if (b->id && b->on_belt && b->result == BOX_PENDING && b->pos_mm >= c->slow_at_mm && b->pos_mm <= G + W)
                slow = 1;
        }
    if (c->plant_bench) bench_tick(motor, gate, slow, dt, t);
    else if (c->plant_pi) pi_tick(motor, gate, slow, t);
    else sim_tick(motor, slow, dt);
    /* the first tick after a safe latch: when the plant itself acted on it (in
     * simulation, the belt stops moving here); linekill reports it */
    if (s->safe_latch && !motor && !gate && s->safe_applied_ns < s->safe_ns) s->safe_applied_ns = line_now_ns();
    enc_hist[nh++ % SPEED_WIN] = s->encoder;
    if (nh >= SPEED_WIN)
        s->speed_mm_s = (uint32_t)(s->encoder - enc_hist[nh % SPEED_WIN]) * c->mm_per_count * (1000.0 / (SPEED_WIN - 1));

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
static char text[3072];
static size_t textlen;
static struct plc_ocb *owner;     /* the connection that owns the outputs, or NULL */

static struct plc_ocb *ocb_calloc(resmgr_context_t *ctp, iofunc_attr_t *a)
{
    (void)a;
    struct plc_ocb *o = calloc(1, sizeof *o);
    if (o) o->pid = ctp->info.pid;
    return o;
}
static void ocb_free(struct plc_ocb *o) { free(o); }
static iofunc_funcs_t ocb_funcs = { .nfuncs = _IOFUNC_NFUNCS, .ocb_calloc = ocb_calloc, .ocb_free = ocb_free };
static iofunc_mount_t mountpoint = { .funcs = &ocb_funcs };

/* plant = pi or bench: motor off and gate home, written to the pins from here,
 * not at the next tick. Called with mx held, so the tick cannot write in between. */
static void pins_safe(void)
{
    if (!s->cfg.plant_pi) return;
    int fails = pi_io_safe();
    s->pins_safe_ns = line_now_ns();
    s->pins_safe_ok = !fails;
    s->gpio_errors += (uint32_t)fails;
}

/* The owner's connection closed: the runtime exited or was killed. Called by the
 * resource manager library when the last fd on this OCB goes away; the kernel
 * closes a dead process's fds itself. There is no client to reply to here. */
static int io_close(resmgr_context_t *ctp, void *reserved, struct plc_ocb *ocb)
{
    if (ocb == owner) {
        pthread_mutex_lock(&mx);
        owner = NULL;
        s->io_owner_pid = 0;
        s->plc_motor_cmd = 0;
        s->plc_gate_cmd = 0;
        int forced = 0;
        /* During an announced program change (hold=<ms>) the runtime unloads and
         * reloads its plugins, so this close is expected: the hold keeps the
         * outputs and its timeout makes them safe if the new program never scans.
         * If the runtime dies in that window, the supervisor's waitpid covers it. */
        if (s->io_safe_on_close && !s->hold_req) {
            if (!s->safe_latch) {     /* already latched: the supervisor's watchdog got there first */
                line_force_safe(s, SAFE_CLOSE);
                s->fault_ns = s->safe_ns;
                forced = 1;
            }
            s->plc_state = PLC_FAULT;
            pins_safe();              /* on the Pi (pi or bench): motor off and gate home on the pins, now */
        }
        pthread_mutex_unlock(&mx);
        if (forced)
            line_event(s, "plant", "Runtime's link to /dev/plc closed (pid %d). Motor off, gate closed.", ocb->pid);
        else if (!s->io_safe_on_close && !s->hold_req)
            line_event(s, "plant", "Runtime's link to /dev/plc closed (pid %d). Outputs left as they were.", ocb->pid);
    }
    return iofunc_close_ocb_default(ctp, reserved, &ocb->hdr);
}

static int io_devctl(resmgr_context_t *ctp, io_devctl_t *msg, struct plc_ocb *ocb)
{
    int rc = iofunc_devctl_default(ctp, msg, &ocb->hdr);
    if (rc != _RESMGR_DEFAULT) return rc;
    void *data = _DEVCTL_DATA(msg->i);
    size_t nbytes = 0;
    rc = EOK;
    pthread_mutex_lock(&mx);
    s->io_devctls++;
    switch (msg->i.dcmd) {
    case DCMD_PLC_CLAIM:
        if (owner && owner != ocb) { rc = EBUSY; break; }
        owner = ocb;
        s->io_owner_pid = ocb->pid;
        s->plc_pid = ocb->pid;
        break;
    case DCMD_PLC_INPUTS: {
        struct plc_dev_inputs *in = data;
        *in = (struct plc_dev_inputs){ .arrival = s->arrival, .gate_beam = s->gate_beam,
                                       .run_switch = s->run_switch, .encoder = s->encoder };
        if (ocb == owner && s->stall_ms > 0) { in->stall_ms = s->stall_ms; s->stall_ms = 0; }
        nbytes = sizeof *in;
        break;
    }
    case DCMD_PLC_OUTPUTS: {
        if (ocb != owner) { rc = EPERM; break; }
        if (msg->i.nbytes < sizeof(struct plc_dev_outputs)) { rc = EINVAL; break; }
        const struct plc_dev_outputs *o = data;
        s->plc_motor_cmd = o->motor != 0;
        s->plc_gate_cmd = o->gate != 0;
        s->scan_period_us = o->scan_period_us;
        s->last_scan_us = o->last_scan_us;
        s->overruns = o->overruns;
        s->plc_scans++;
        s->plc_last_scan_ns = line_now_ns();
        break;
    }
    case DCMD_PLC_REPORT: {
        if (ocb != owner) { rc = EPERM; break; }
        if (msg->i.nbytes < sizeof(struct plc_dev_report)) { rc = EINVAL; break; }
        const struct plc_dev_report *r = data;
        int changed = s->plc_state != r->state || strncmp(s->program, r->program, sizeof s->program);
        if (r->state != PLC_RUNNING) { s->plc_motor_cmd = 0; s->plc_gate_cmd = 0; }
        if (r->reset_stats) { s->overruns = 0; s->plc_scans = 0; }
        snprintf(s->program, sizeof s->program, "%.*s", (int)sizeof r->program, r->program);
        s->plc_pid = ocb->pid;
        s->plc_state = r->state;
        pthread_mutex_unlock(&mx);
        if (changed && r->state == PLC_RUNNING) line_event(s, "plc", "PLC running program %s", s->program);
        else if (changed) line_event(s, "plc", "PLC %s", plc_state_name(r->state));
        pthread_mutex_lock(&mx);
        break;
    }
    default:
        rc = ENOSYS;
    }
    pthread_mutex_unlock(&mx);
    if (rc != EOK) return rc;
    memset(&msg->o, 0, sizeof msg->o);
    msg->o.nbytes = nbytes;
    return _RESMGR_PTR(ctp, &msg->o, sizeof msg->o + nbytes);
}

static size_t render(char *b, size_t cap)
{
    size_t o = 0;
#define P(...) do { if (o < cap) o += (size_t)snprintf(b + o, cap - o, __VA_ARGS__); } while (0)
    pthread_mutex_lock(&mx);
    if (s->cfg.plant_bench)
        P("plant           bench rig: belt simulated; real pins on the Raspberry Pi 5 GPIO: %s; %u GPIO messages refused\n",
          pi_io_describe(), s->gpio_errors);
    else if (s->cfg.plant_pi) P("plant           Raspberry Pi 5 GPIO: %s; %u GPIO messages refused\n", pi_io_describe(), s->gpio_errors);
    else P("plant           simulated\n");
    if (s->cfg.plant_bench)
        P("real beams      arrival %s, gate %s; %u arrival breaks started a box, %u gate breaks logged\n",
          s->real_arrival ? "blocked" : "clear", s->real_gate ? "blocked" : "clear", s->real_arrival_breaks,
          s->real_gate_breaks);
    P("arrival beam    %s\n", s->arrival ? "blocked" : "clear");
    P("gate beam       %s\n", s->gate_beam ? "blocked" : "clear");
    P("run switch      %s\n", s->run_switch ? "on" : "off");
    P("encoder         %u counts (%.1f mm)\n", s->encoder, s->belt_pos_mm);
    P("belt motor      %s\n", s->motor_out ? "on" : "off");
    P("belt speed      %.0f mm/s\n", s->speed_mm_s);
    if (s->cfg.plant_pi && !s->cfg.plant_bench) P("motor duty      %.0f %%\n", s->duty_pct);
    P("gate            %s\n", s->gate_out ? "divert" : "home");
    if (s->gate_fired_valid) P("gate fired at   %.0f mm (gate at %.0f mm)\n", s->gate_fired_at_mm, s->cfg.sensor_to_gate_mm);
    if (s->beam_to_beam_mm > 0) P("beam to beam    %.1f mm (last box, by encoder)\n", s->beam_to_beam_mm);
    if (s->swing_ms > 0) P("gate swing      %.0f ms (command to the gate beam)\n", s->swing_ms);
    if (s->pins_safe_ns && s->pins_safe_ns >= s->safe_ns)
        P("pins made safe  %.3f ms after the safe latch, by lineplant on close%s\n", (s->pins_safe_ns - s->safe_ns) / 1e6,
          s->pins_safe_ok ? "" : " (a GPIO write was refused)");
    int64_t now = line_now_ns();
    if (now < s->jog_until_ns) P("jog             %.1f s left\n", (s->jog_until_ns - now) / 1e9);
    if (now < s->swing_until_ns) P("swing           %.1f s left\n", (s->swing_until_ns - now) / 1e9);
    P("slowdown        %s\n", s->slowdown ? "on" : "off");
    P("plc             %s%s%s\n", plc_state_name(s->plc_state), s->program[0] ? ", program " : "", s->program);
    P("supervisor      %s%s\n", sup_state_name(s->sup_state), s->safe_latch ? ", outputs held safe" : "");
    P("restarts        %u\n", s->restarts);
    if (s->io_owner_pid) P("outputs owner   pid %d (devctl), safe on close %s\n", s->io_owner_pid, s->io_safe_on_close ? "on" : "off");
    else P("outputs owner   none%s\n", s->io_safe_on_close ? "" : " (safe on close off)");
    P("scans           %llu since the program started, %u late (more than 1.5x the scan period after the one before)\n",
      (unsigned long long)s->plc_scans, s->overruns);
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
        /* plant = pi: a box is real, tracked from the arrival beam. plant = bench
         * takes it as well as a real arrival break */
        if (s->cfg.plant_pi && !s->cfg.plant_bench) { pthread_mutex_unlock(&mx); return EINVAL; }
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
            /* the gate goes home for the swap: no program can end a divert pulse
             * while the runtime is stopped, so a held gate would divert every box
             * that reaches it until the new program's first scan */
            s->hold_gate = 0;
            s->hold_seen_stop = 0;
            s->hold_last_scan_ns = s->plc_last_scan_ns;
            s->hold_t0_ns = line_now_ns();
            s->hold_until_ns = s->hold_t0_ns + (int64_t)iv * 1000000LL;
            s->hold_req = 1;
        } else if (iv > 0) rc = EBUSY;
        else s->hold_req = 0;
    }
    else if ((!strcmp(k, "jog") || !strcmp(k, "swing")) && v) {
        /* jog=<ms>, swing=<ms>: maintenance, only with no runtime connected and
         * nothing latched safe; 0 stops it */
        int64_t *until = !strcmp(k, "jog") ? &s->jog_until_ns : &s->swing_until_ns;
        if (iv > 0 && (s->io_owner_pid || s->safe_latch || s->plc_state == PLC_RUNNING)) rc = EBUSY;
        else *until = iv > 0 ? line_now_ns() + (int64_t)iv * 1000000LL : 0;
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
    int status = iofunc_read_verify(ctp, msg, &ocb->hdr, NULL);
    if (status != EOK) return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) return ENOSYS;
    if (ocb->hdr.offset == 0) textlen = render(text, sizeof text);
    size_t off = (size_t)ocb->hdr.offset, n = 0;
    if (off < textlen) {
        n = textlen - off;
        if (n > _IO_READ_GET_NBYTES(msg)) n = _IO_READ_GET_NBYTES(msg);
    }
    _IO_SET_READ_NBYTES(ctp, n);
    if (n == 0) return _RESMGR_NPARTS(0);
    SETIOV(ctp->iov, text + off, n);
    ocb->hdr.offset += n;
    return _RESMGR_NPARTS(1);
}

static int io_write(resmgr_context_t *ctp, io_write_t *msg, RESMGR_OCB_T *ocb)
{
    int status = iofunc_write_verify(ctp, msg, &ocb->hdr, NULL);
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

/* SIGTERM or SIGINT (slay, Ctrl-C): leave the pins safe on the way out. A
 * SIGKILL cannot be caught; then rpi_gpio's own close handler is what is left
 * ([unverified] it zeroes the PWM duty of a client that goes away). */
static void on_term(int sig)
{
    (void)sig;
    if (s && s->cfg.plant_pi) pi_io_safe();
    _exit(0);
}

int main(int argc, char **argv)
{
    const char *cfg = "config/line.conf";
    for (int i = 1; i + 1 < argc; i += 2)
        if (!strcmp(argv[i], "-c")) cfg = argv[i + 1];
    s = line_map(1);
    if (!s) return 1;
    line_cfg_load(&s->cfg, cfg);
    line_cfg_env(&s->cfg);
    if (s->cfg.plant_pi) {
        char err[256];
        if (pi_io_open(&s->cfg, err, sizeof err) == -1) {
            fprintf(stderr, "lineplant: plant = %s: %s\n", line_plant_name(&s->cfg), err);
            pi_io_safe();
            return 1;
        }
    }
    signal(SIGTERM, on_term);
    signal(SIGINT, on_term);
    s->belt_speed_set = s->cfg.belt_speed_mm_s;
    s->run_switch = 1;
    s->plc_state = PLC_STOPPED;
    const char *soc = getenv("QNX_SAFE_ON_CLOSE");
    s->io_safe_on_close = !(soc && !strcmp(soc, "0"));

    dispatch_t *dpp = dispatch_create();
    resmgr_attr_t rattr;
    memset(&rattr, 0, sizeof rattr);
    rattr.nparts_max = 1;
    rattr.msg_max_size = 2048;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect_funcs, _RESMGR_IO_NFUNCS, &io_funcs);
    io_funcs.read = io_read;
    io_funcs.write = io_write;
    io_funcs.devctl = io_devctl;
    io_funcs.close_ocb = io_close;
    /* /dev/plc is read-write for root and the runtime's group only (runtime_user in
     * line.conf). Any other user is refused at open(), before a message reaches us. */
    iofunc_attr_init(&attr, S_IFCHR | 0660, NULL, NULL);
    attr.uid = attr.gid = 0;
    if (strcmp(s->cfg.runtime_user, "root")) {
        struct passwd *pw = getpwnam(s->cfg.runtime_user);
        if (!pw) {
            fprintf(stderr, "lineplant: runtime_user %s: no such user. Create it (qnx/deploy.sh does) "
                    "or set runtime_user = root in line.conf\n", s->cfg.runtime_user);
            return 1;
        }
        attr.gid = pw->pw_gid;
    }
    attr.mount = &mountpoint;
    if (secpol_attach(dpp, &rattr, LINE_DEV, &connect_funcs, &io_funcs, &attr) == -1 &&
        resmgr_attach(dpp, &rattr, LINE_DEV, _FTYPE_ANY, 0, &connect_funcs, &io_funcs, &attr) == -1) {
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
    set_sched(SCHED_FIFO, RESMGR_PRIO);

    line_event(s, "plant", "Line up: gate at %.0f mm, belt %.0f mm/s, %.3f mm/count",
               s->cfg.sensor_to_gate_mm, s->cfg.belt_speed_mm_s, s->cfg.mm_per_count);
    if (s->cfg.plant_bench) line_event(s, "plant", "Bench rig, belt simulated. Pi 5 GPIO: %.50s", pi_io_describe());
    else if (s->cfg.plant_pi) line_event(s, "plant", "Pi 5 GPIO: %.80s", pi_io_describe());
    if (!s->io_safe_on_close) line_event(s, "plant", "Safe on close is off (QNX_SAFE_ON_CLOSE=0)");
    dispatch_context_t *ctp = dispatch_context_alloc(dpp);
    for (;;) {
        if ((ctp = dispatch_block(ctp)) == NULL) { perror("dispatch_block"); return 1; }
        dispatch_handler(ctp);
    }
}
