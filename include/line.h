/* Shared definitions for the conveyor line around the OpenPLC runtime.
 *
 * Processes:
 *   lineplant   the I/O owner. With plant = sim it is also the conveyor physics;
 *               with plant = pi it drives the Raspberry Pi 5's GPIO through QNX's
 *               rpi_gpio resource manager (plant/pi_io.c); with plant = bench it
 *               simulates the belt and drives the Pi's real outputs and beams (the
 *               bench rig). It serves /dev/plc, a text view of the I/O image that
 *               also takes operator commands.
 *   plc_main    OpenPLC Runtime v4. Its conveyor plugin copies the inputs from
 *               this block into the PLC image each scan and its outputs back.
 *   linesup     supervisor: spawns plc_main, watches it, latches safe outputs
 *               (motor off, gate home) when it dies or stops scanning.
 *   hmi-server  serves the line state as JSON and SSE from the shared block.
 *
 * The shared block /dev/shmem/openplc_line holds the line's I/O and state.
 * lineplant writes the plant fields and, from the runtime's devctl messages on
 * /dev/plc, the controller fields; linesup writes the supervisor fields;
 * hmi-server only reads. The block is mode 0600 and the runtime never maps it
 * (unless QNX_IO_DEVCTL=0 brings back the old direct path). The runtime runs as
 * its own user (runtime_user, default plc); /dev/plc is mode 0660, group plc. */
#ifndef OPENPLC_QNX_LINE_H
#define OPENPLC_QNX_LINE_H

#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <time.h>
#include <unistd.h>

#define LINE_SHM      "/openplc_line"
#define LINE_DEV      "/dev/plc"
#define LINE_MAGIC    0x4f504c4eu   /* "OPLN" */
#define LINE_VERSION  7
#define LINE_NBOX     8
#define LINE_NEV      32
#define LINE_EVLEN    96

/* PLC state as the plugin reports it (plc.state in the HMI contract). */
enum { PLC_STOPPED, PLC_RUNNING, PLC_TRANSITIONING, PLC_FAULT };
/* supervisor.state */
enum { SUP_OK, SUP_SAFE_STATE, SUP_RESTARTING };
/* boxes[].result */
enum { BOX_PENDING, BOX_DIVERTED, BOX_MISSED, BOX_PASSED };
/* why the outputs were forced safe */
enum { SAFE_NONE, SAFE_EXIT, SAFE_WATCHDOG, SAFE_SHUTDOWN, SAFE_CRASHLOOP, SAFE_CLOSE };

/* config/line.conf. Until the operator measures the real conveyor these are
 * an earlier prototype's numbers. */
struct line_cfg {
    double encoder_counts_per_rev;
    double mm_per_count;
    double sensor_to_gate_mm;
    double divert_window_mm;
    double box_len_mm;
    double belt_len_mm;
    double box_start_mm;
    double infeed_mm;               /* belt length before the arrival beam (drawing only) */
    double gate_swing_ms;
    double gate_hold_ms;
    double belt_speed_mm_s;
    double slow_at_mm;
    double slow_speed_mm_s;
    int    watchdog_ms;
    int    resume_auto;             /* after a restart: 0 = hold outputs safe until Start, 1 = resume */
    int    restart_delay_ms;
    int    runtime_priority;        /* SCHED_FIFO priority linesup spawns plc_main at */
    char   runtime_user[32];        /* the user plc_main runs as ("root" keeps it root); /dev/plc is
                                     * read-write for this user's group only */

    /* plant backend; the environment variable PLANT overrides the file:
     *   sim    the simulated conveyor             plant_pi 0, plant_bench 0
     *   pi     Raspberry Pi 5 GPIO, a real belt   plant_pi 1, plant_bench 0
     *   bench  the bench rig: the belt simulated  plant_pi 1, plant_bench 1
     *          on the Pi; LED (motor), gate servo and both beams real
     * plant_pi means lineplant writes the Pi's pins, so the close path writes them */
    int    plant_pi;
    int    plant_bench;
    /* Pi 5 wiring: BCM GPIO numbers (README "Wiring" has the header pins) */
    int    pin_encoder_a, pin_arrival, pin_gate_beam;
    int    pin_motor_pwm, pin_motor_dir, pin_servo;
    int    beam_blocked_level;      /* the beam receiver's output level while a box blocks the beam */
    int    motor_onoff;             /* motor_drive = onoff: plain on/off output, no PWM */
    int    motor_pwm_hz;
    double motor_duty_pct;          /* PWM duty for belt_speed_mm_s */
    double slow_duty_pct;           /* PWM duty for the slowdown (slow_speed_mm_s) */
    int    servo_pulse;             /* servo_drive = pulse: lineplant times the servo pulses itself */
    int    servo_hz, servo_home_us, servo_divert_us;
    int    beam_holdoff_ms;         /* bench: a real beam break this soon after the last one is ignored */
    int    pin_marker;              /* linekill -m raises it just before the kill (logic analyzer trigger) */
};

struct line_box {
    int32_t id;
    int32_t result;
    int32_t on_belt;
    int32_t gate_fired;      /* the gate fired while this box was the one being handled */
    double  pos_mm;          /* leading edge, mm past the arrival beam */
    int32_t has_fire, has_beam;     /* encoder latched at the gate firing / at the gate beam */
    uint32_t enc_fire, enc_beam;
    int32_t has_arrival;
    uint32_t enc_arrival;           /* encoder latched at the arrival beam */
    float   fired_at_mm;            /* measured: gate position minus encoder travel from fire to beam */
    float   truth_at_mm;            /* simulation only: the box's true position at the fire */
    char    program[48];            /* PLC program when the box was placed; replaced by the one that fired the gate */
};

struct line_event {
    int64_t t_ns;
    char    text[LINE_EVLEN];
};

struct line_state {
    uint32_t magic, version;
    pthread_mutex_t ev_mx;            /* process-shared; guards ev[] */
    struct line_cfg cfg;

    /* plant: what the sensors and actuators see */
    int64_t  t_ns;                    /* last plant tick */
    uint32_t encoder;
    int32_t  arrival, gate_beam, run_switch;
    double   belt_pos_mm;
    double   speed_mm_s;
    double   belt_speed_set;          /* current motor speed (mm/s) when running */
    int32_t  slowdown;                /* 1: each box slows the belt at slow_at_mm until it clears the gate */
    int32_t  motor_out, gate_out;     /* applied to the actuators, after the safe override */
    double   duty_pct;                /* plant = pi: the motor PWM duty applied */
    int64_t  pins_safe_ns;            /* plant = pi: when lineplant itself last wrote motor off and gate home to the pins */
    int32_t  pins_safe_ok;            /* 1 if rpi_gpio accepted every one of those writes */
    int64_t  safe_applied_ns;         /* the end of the first plant tick that ran with the safe latch set: the simulated
                                       * belt (or, with plant = pi, the tick's own pin writes) took motor off and gate home */
    uint32_t gpio_errors;             /* plant = pi: GPIO messages rpi_gpio refused */
    int32_t  real_arrival, real_gate; /* plant = bench: the real beams (1 = blocked); the PLC sees the simulated ones */
    uint32_t real_arrival_breaks;     /* plant = bench: real arrival beam breaks that started a simulated box */
    uint32_t real_gate_breaks;        /* plant = bench: real gate beam breaks (logged only) */
    int64_t  jog_until_ns;            /* maintenance (no runtime connected): motor on until then */
    int64_t  swing_until_ns;          /* maintenance: gate out until then */
    int64_t  swing_cmd_ns;            /* when the last maintenance swing was commanded */
    float    swing_ms;                /* measured: swing command to the gate beam blocking (0: not seen) */
    float    beam_to_beam_mm;         /* measured: encoder travel of the last box from the arrival beam to the gate beam */
    int32_t  gate_fired_valid;
    float    gate_fired_at_mm;
    uint32_t next_box_id;
    uint32_t box_seq;                 /* boxes[] ring, newest at box_seq - 1 */
    struct line_box boxes[LINE_NBOX];

    /* controller, written by the conveyor plugin inside plc_main */
    int32_t  plc_pid;
    int32_t  plc_state;
    char     program[48];
    int32_t  plc_motor_cmd, plc_gate_cmd;
    int64_t  plc_last_scan_ns;
    uint64_t plc_scans;
    uint32_t scan_period_us, last_scan_us, overruns;
    int32_t  stall_ms;                /* test: the next scan spins this long (a runaway scan) */

    /* program change (qnx/load-program.sh): lineplant holds the outputs at their
     * last values while the runtime is stopped for the swap, so the belt keeps
     * moving; the new program's first scan takes them over again */
    int32_t  hold_req;                /* a hold is active */
    int32_t  hold_motor, hold_gate;   /* the values held */
    int32_t  hold_seen_stop;          /* the runtime has left RUNNING since the hold began */
    int64_t  hold_t0_ns, hold_until_ns;
    int64_t  hold_last_scan_ns;       /* the old program's last scan */
    uint32_t swaps, swap_pause_us;    /* completed changes; scan gap of the last one */

    /* /dev/plc output owner (the runtime's conveyor plugin, through devctl) */
    int32_t  io_owner_pid;            /* 0: no owner */
    int32_t  io_safe_on_close;        /* QNX_SAFE_ON_CLOSE: 1 = the owner's close forces outputs safe */
    uint64_t io_devctls;              /* devctl messages handled */

    /* supervisor */
    int32_t  sup_pid, sup_state, child_pid;
    int32_t  safe_latch;              /* while set, the plant holds motor off and gate home */
    int32_t  safe_reason;
    int32_t  start_req;               /* operator Start: release the safe latch after a restart */
    uint32_t restarts, safe_count;
    int64_t  fault_ns, safe_ns, spawn_ns, running_ns;
    char     sup_last[64];

    /* event ring, newest at ev_seq - 1 */
    uint32_t ev_seq;
    struct line_event ev[LINE_NEV];
};

static inline int64_t line_now_ns(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (int64_t)ts.tv_sec * 1000000000LL + ts.tv_nsec;
}

static inline struct line_state *line_map(int create)
{
    int fd = shm_open(LINE_SHM, O_RDWR | (create ? O_CREAT : 0), 0600);
    if (fd == -1) { if (create) perror("shm_open " LINE_SHM); return NULL; }
    if (create && ftruncate(fd, sizeof(struct line_state)) == -1) { perror("ftruncate"); close(fd); return NULL; }
    struct line_state *s = mmap(NULL, sizeof *s, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    close(fd);
    if (s == MAP_FAILED) { perror("mmap"); return NULL; }
    if (create) {
        memset(s, 0, sizeof *s);
        pthread_mutexattr_t ma;
        pthread_mutexattr_init(&ma);
        pthread_mutexattr_setpshared(&ma, PTHREAD_PROCESS_SHARED);
        /* robust: a process that dies holding it (kill -9 of hmi-server mid-read)
         * must not hang the plant tick and the supervisor; see line_ev_lock */
        pthread_mutexattr_setrobust(&ma, PTHREAD_MUTEX_ROBUST);
        pthread_mutex_init(&s->ev_mx, &ma);
        pthread_mutexattr_destroy(&ma);
        s->version = LINE_VERSION;
        s->magic = LINE_MAGIC;
    } else if (s->magic != LINE_MAGIC || s->version != LINE_VERSION) {
        fprintf(stderr, "%s not initialised: start lineplant first\n", LINE_SHM);
        munmap(s, sizeof *s);
        return NULL;
    }
    return s;
}

/* The one place outputs are forced safe: motor off, gate home. The latch makes
 * the plant keep them there until it is released (a Start, or resume=auto). */
static inline void line_force_safe(struct line_state *s, int reason)
{
    s->safe_latch = 1;
    s->motor_out = 0;
    s->gate_out = 0;
    s->safe_ns = line_now_ns();
    s->safe_reason = reason;
    s->safe_count++;
}

/* Lock the event ring. If the last holder died with it locked, the ring is at
 * worst one half-written entry: mark the mutex consistent and carry on. */
static inline void line_ev_lock(struct line_state *s)
{
    if (pthread_mutex_lock(&s->ev_mx) == EOWNERDEAD) pthread_mutex_consistent(&s->ev_mx);
}

/* Append one line event (also printed to stdout with the process tag). */
static inline void line_event(struct line_state *s, const char *tag, const char *fmt, ...)
{
    char text[LINE_EVLEN];
    va_list ap;
    va_start(ap, fmt);
    vsnprintf(text, sizeof text, fmt, ap);
    va_end(ap);
    int64_t t = line_now_ns();
    line_ev_lock(s);
    struct line_event *e = &s->ev[s->ev_seq % LINE_NEV];
    e->t_ns = t;
    memcpy(e->text, text, sizeof text);
    s->ev_seq++;
    pthread_mutex_unlock(&s->ev_mx);
    printf("[%10.3f] %s: %s\n", t / 1e9, tag, text);
    fflush(stdout);
}

/* plant = sim | pi | bench. Returns -1 (and leaves sim) for anything else. */
static inline int line_plant_set(struct line_cfg *c, const char *v)
{
    int pi = !strcmp(v, "pi"), bench = !strcmp(v, "bench");
    c->plant_pi = pi || bench;
    c->plant_bench = bench;
    return pi || bench || !strcmp(v, "sim") ? 0 : -1;
}

static inline const char *line_plant_name(const struct line_cfg *c)
{
    return c->plant_bench ? "bench" : c->plant_pi ? "pi" : "sim";
}

/* key = value lines; '#' starts a comment. Unknown keys are reported. */
static inline int line_cfg_load(struct line_cfg *c, const char *path)
{
    *c = (struct line_cfg){
        .encoder_counts_per_rev = 600, .mm_per_count = 0.1, .sensor_to_gate_mm = 300,
        .divert_window_mm = 20, .box_len_mm = 40, .belt_len_mm = 530, .box_start_mm = -20, .infeed_mm = 100,
        .gate_swing_ms = 0, .gate_hold_ms = 200, .belt_speed_mm_s = 200, .slow_at_mm = 150,
        .slow_speed_mm_s = 100, .watchdog_ms = 50, .resume_auto = 0, .restart_delay_ms = 1500,
        .runtime_priority = 20, .runtime_user = "plc",
        .plant_pi = 0, .pin_encoder_a = 17, .pin_arrival = 22, .pin_gate_beam = 23, .pin_motor_pwm = 19,
        .pin_motor_dir = 26, .pin_servo = 18, .beam_blocked_level = 0, .motor_onoff = 0, .motor_pwm_hz = 1000,
        .motor_duty_pct = 70, .slow_duty_pct = 35, .servo_pulse = 0, .servo_hz = 50, .servo_home_us = 1000,
        .servo_divert_us = 2000, .beam_holdoff_ms = 300, .pin_marker = 24,
    };
    FILE *f = fopen(path, "r");
    if (!f) { fprintf(stderr, "config %s: %s (using defaults)\n", path, strerror(errno)); return -1; }
    char line[256];
    while (fgets(line, sizeof line, f)) {
        char *h = strchr(line, '#');
        if (h) *h = 0;
        char k[64], v[64];
        if (sscanf(line, " %63[a-z_] = %63s", k, v) != 2) continue;
        double d = atof(v);
#define K(name) else if (!strcmp(k, #name)) c->name = d
        if (0) {}
        K(encoder_counts_per_rev); K(mm_per_count); K(sensor_to_gate_mm); K(divert_window_mm);
        K(box_len_mm); K(belt_len_mm); K(box_start_mm); K(infeed_mm); K(gate_swing_ms); K(gate_hold_ms);
        K(belt_speed_mm_s); K(slow_at_mm); K(slow_speed_mm_s);
        else if (!strcmp(k, "watchdog_ms")) c->watchdog_ms = (int)d;
        else if (!strcmp(k, "restart_delay_ms")) c->restart_delay_ms = (int)d;
        else if (!strcmp(k, "runtime_priority")) c->runtime_priority = (int)d;
        else if (!strcmp(k, "runtime_user")) snprintf(c->runtime_user, sizeof c->runtime_user, "%.31s", v);
        else if (!strcmp(k, "resume_after_restart")) c->resume_auto = !strcmp(v, "auto");
        else if (!strcmp(k, "plant")) {
            if (line_plant_set(c, v) == -1) fprintf(stderr, "config %s: plant = %s (sim, pi or bench)\n", path, v);
        }
        else if (!strcmp(k, "motor_drive")) c->motor_onoff = !strcmp(v, "onoff");
        else if (!strcmp(k, "servo_drive")) c->servo_pulse = !strcmp(v, "pulse");
        K(motor_duty_pct); K(slow_duty_pct);
#define I(name) else if (!strcmp(k, #name)) c->name = (int)d
        I(pin_encoder_a); I(pin_arrival); I(pin_gate_beam); I(pin_motor_pwm); I(pin_motor_dir); I(pin_servo);
        I(beam_blocked_level); I(motor_pwm_hz); I(servo_hz); I(servo_home_us); I(servo_divert_us);
        I(beam_holdoff_ms); I(pin_marker);
#undef I
        else fprintf(stderr, "config %s: unknown key %s\n", path, k);
#undef K
    }
    fclose(f);
    return 0;
}

/* PLANT=sim|pi|bench in the environment overrides plant in the file. */
static inline void line_cfg_env(struct line_cfg *c)
{
    const char *p = getenv("PLANT");
    if (p && *p && line_plant_set(c, p) == -1) fprintf(stderr, "PLANT=%s: sim, pi or bench\n", p);
}

static inline const char *plc_state_name(int s)
{
    static const char *n[] = { "STOPPED", "RUNNING", "TRANSITIONING", "FAULT" };
    return s >= 0 && s <= PLC_FAULT ? n[s] : "FAULT";
}
static inline const char *sup_state_name(int s)
{
    static const char *n[] = { "OK", "SAFE_STATE", "RESTARTING" };
    return s >= 0 && s <= SUP_RESTARTING ? n[s] : "SAFE_STATE";
}
static inline const char *box_result_name(int r)
{
    static const char *n[] = { "pending", "diverted", "missed", "passed" };
    return r >= 0 && r <= BOX_PASSED ? n[r] : "pending";
}

#endif
