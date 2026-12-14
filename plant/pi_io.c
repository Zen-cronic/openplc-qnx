/* lineplant's Raspberry Pi 5 I/O (plant = pi and plant = bench), through QNX's rpi_gpio resource
 * manager at /dev/gpio. lineplant is the only process that writes these pins.
 *
 * The interface is QNX's own message header, <sys/rpi_gpio.h>, from
 * https://github.com/qnx/Raspberry-Pi-Hardware-Component-Samples
 * (common/system/gpio/sys/rpi_gpio.h). scripts/fetch-upstream.sh fetches it at
 * the pinned commit in scripts/upstream.env; it is not committed here. Each
 * message is used the way QNX's client library in the same repo uses it
 * (common/rpi_gpio/rpi_gpio.c) and its samples:
 *   RPI_GPIO_SET_SELECT, RPI_GPIO_PUD  direction and pull-up (rpi_gpio_setup_pull)
 *   RPI_GPIO_READ, RPI_GPIO_WRITE      levels (rpi_gpio_input, rpi_gpio_output)
 *   RPI_GPIO_ADD_EVENT                 a registered pulse per edge
 *                                      (rpi_gpio_add_event_detect; registered once and
 *                                      delivered on every edge: rotary-encoder sample)
 *   RPI_GPIO_PWM_SETUP, _PWM_DUTY      mark-space PWM (servo and motor-controller samples)
 *
 * What the header does not say, and this file relies on, is marked [unverified]:
 * it comes from a copy of the resource manager's source, not from the image on
 * our Pi, and qnx/pi-check.sh checks each one on the first boot.
 *
 * Wiring (config/line.conf, docs/raspberry-pi.md, "Bench wiring"):
 *   pin_encoder_a   input, pull-up, rising edges counted by edge_thread
 *   pin_arrival     input, pull-up, both edges: blocked/clear + encoder latched at the edge
 *   pin_gate_beam   input, pull-up, both edges: the same
 *   pin_motor_pwm   DRV8871 IN1: PWM duty = belt speed (or plain on/off, motor_drive = onoff)
 *   pin_motor_dir   DRV8871 IN2: held low (forward). IN1 and IN2 both low = the motor coasts
 *   pin_servo       MG90S signal: 50 Hz PWM, servo_home_us or servo_divert_us
 *                   (or servo_drive = pulse: servo_thread times the pulses itself)
 *
 * plant = bench (the bench rig: the belt simulated, these pins real):
 *   pin_motor_pwm   an LED with a 220 ohm resistor (330 also works), on/off: lit = motor on
 *   pin_servo       the MG90S, as above
 *   pin_arrival, pin_gate_beam   as above; lineplant starts a simulated box at a
 *                   real arrival break and logs a real gate break
 *   no encoder and no pin_motor_dir (there is no DRV8871) */
#include "pi_io.h"
#include <math.h>
#include <stdatomic.h>
#include <sys/neutrino.h>
#include <sys/iomsg.h>
#include <sys/rpi_gpio.h>

#define EDGE_PRIO   62      /* the edge pulses and the thread that counts them: above the 1 ms tick (60) */
#define SERVO_PRIO  61      /* servo_drive = pulse only */
#define MOTOR_RANGE 1000    /* motor duty in 0.1 % steps */
#define SERVO_RANGE 4000    /* servo duty steps: 5 us each at 50 Hz. [unverified] rpi_gpio's
                             * hardware PWM takes a range up to 4095; QNX's library always sends 1024 */
#define POLL_TICKS  10      /* read the beam levels every 10 ms, besides the edge pulses */

enum { EV_ENCODER = 1, EV_ARRIVAL, EV_GATE };

static const struct line_cfg *cfg;
static int gfd = -1;                    /* our one connection to /dev/gpio/msg; the events belong to it */
static int ev_chid = -1, ev_coid = -1;
static int motor_pwm, servo_pwm;        /* 1 = rpi_gpio PWM; 0 = plain output (motor) / our own pulses (servo) */
static char describe[160];

static _Atomic uint32_t encoder;
static _Atomic int arrival_blocked, gate_blocked;
static _Atomic uint32_t arrival_edges, gate_edges, enc_at_arrival, enc_at_gate;
static _Atomic int64_t gate_edge_ns;
static _Atomic unsigned servo_us;       /* servo_drive = pulse: the pulse width servo_thread sends */

/* last values written, to write only changes; -1 = unknown */
static int last_motor_duty = -1, last_gate = -1;

static int64_t now_ns(void) { return line_now_ns(); }

/* One rpi_gpio_msg_t. out != NULL: the reply's value. */
static int gmsg(unsigned subtype, int gpio, unsigned value, unsigned *out)
{
    rpi_gpio_msg_t m = { .hdr.type = _IO_MSG, .hdr.subtype = subtype, .hdr.mgrid = RPI_GPIO_IOMGR,
                         .gpio = (unsigned)gpio, .value = value };
    if (MsgSend(gfd, &m, sizeof m, out ? &m : NULL, out ? sizeof m : 0) == -1) return -1;
    if (out) *out = m.value;
    return 0;
}

static int set_output(int gpio, int level)
{
    if (gmsg(RPI_GPIO_SET_SELECT, gpio, RPI_GPIO_FUNC_OUT, NULL) == -1) return -1;
    return gmsg(RPI_GPIO_WRITE, gpio, level ? 1 : 0, NULL);
}

/* [unverified] rpi_gpio refuses a WRITE unless the pin is an output, so this
 * needs set_output first. */
static int write_pin(int gpio, int level) { return gmsg(RPI_GPIO_WRITE, gpio, level ? 1 : 0, NULL); }

/* [unverified] and a READ unless the pin is an input. Returns 0/1, or -1. */
static int read_pin(int gpio)
{
    unsigned v;
    return gmsg(RPI_GPIO_READ, gpio, 1, &v) == -1 ? -1 : (int)(v != 0);
}

static int pwm_setup(int gpio, unsigned hz, unsigned range)
{
    rpi_gpio_pwm_t m = { .hdr.type = _IO_MSG, .hdr.subtype = RPI_GPIO_PWM_SETUP, .hdr.mgrid = RPI_GPIO_IOMGR,
                         .gpio = (unsigned)gpio, .frequency = hz, .range = range, .mode = RPI_PWM_MODE_MS };
    return MsgSend(gfd, &m, sizeof m, NULL, 0) == -1 ? -1 : 0;
}

static int pwm_duty(int gpio, unsigned duty) { return gmsg(RPI_GPIO_PWM_DUTY, gpio, duty, NULL); }

static unsigned servo_duty(int us)
{
    return (unsigned)llround((double)us * cfg->servo_hz * SERVO_RANGE / 1e6);
}

static int input(int gpio)
{
    if (gmsg(RPI_GPIO_SET_SELECT, gpio, RPI_GPIO_FUNC_IN, NULL) == -1) return -1;
    return gmsg(RPI_GPIO_PUD, gpio, RPI_GPIO_PUD_UP, NULL);
}

/* Ask rpi_gpio for a pulse on each edge. The event is registered against our
 * connection first, as QNX's library does (MsgRegisterEvent). [unverified] one
 * event per pin; match = 1 delivers every edge, not every Nth. */
static int add_event(int gpio, unsigned detect, int id)
{
    rpi_gpio_event_t m = { .hdr.type = _IO_MSG, .hdr.subtype = RPI_GPIO_ADD_EVENT, .hdr.mgrid = RPI_GPIO_IOMGR,
                           .gpio = (unsigned)gpio, .detect = detect, .match = 1 };
    SIGEV_PULSE_INIT(&m.event, ev_coid, EDGE_PRIO, _PULSE_CODE_MINAVAIL, id);
    if (MsgRegisterEvent(&m.event, gfd) == -1) return -1;
    return MsgSend(gfd, &m, sizeof m, NULL, 0) == -1 ? -1 : 0;
}

static int blocked(int level) { return level == cfg->beam_blocked_level; }

/* A beam changed (from its edge pulse, or from the 10 ms poll): latch the
 * encoder at the moment the beam went blocked. */
static void beam_level(int gate, int level)
{
    if (level < 0) return;
    int b = blocked(level);
    _Atomic int *st = gate ? &gate_blocked : &arrival_blocked;
    if (atomic_exchange(st, b) == b || !b) return;
    uint32_t e = atomic_load(&encoder);
    if (gate) {
        atomic_store(&enc_at_gate, e);
        atomic_store(&gate_edge_ns, now_ns());
        atomic_fetch_add(&gate_edges, 1);
    } else {
        atomic_store(&enc_at_arrival, e);
        atomic_fetch_add(&arrival_edges, 1);
    }
}

/* Every edge pulse lands here. The encoder only counts; a beam edge reads the
 * pin to know which way it went. [unverified] whether rpi_gpio delivers every
 * encoder edge at full belt speed: qnx/pi-check.sh and qnx/calibrate.sh compare
 * hand-turned counts with counts under power. */
static void *edge_thread(void *arg)
{
    (void)arg;
    struct _pulse p;
    for (;;) {
        if (MsgReceivePulse(ev_chid, &p, sizeof p, NULL) == -1) continue;
        if (p.code != _PULSE_CODE_MINAVAIL) continue;
        switch (p.value.sival_int) {
        case EV_ENCODER: atomic_fetch_add(&encoder, 1); break;
        case EV_ARRIVAL: beam_level(0, read_pin(cfg->pin_arrival)); break;
        case EV_GATE:    beam_level(1, read_pin(cfg->pin_gate_beam)); break;
        }
    }
    return NULL;
}

/* servo_drive = pulse: one pulse every period, timed by this thread. The period
 * comes from a QNX timer pulse; the pulse width is a busy wait on
 * CLOCK_MONOTONIC (1 to 2.5 ms out of 20 ms), because the timer tick is 1 ms. */
static void *servo_thread(void *arg)
{
    (void)arg;
    int chid = ChannelCreate(_NTO_CHF_PRIVATE);
    int coid = ConnectAttach(0, 0, chid, _NTO_SIDE_CHANNEL, 0);
    struct sigevent ev;
    SIGEV_PULSE_INIT(&ev, coid, SERVO_PRIO, 1, 0);
    timer_t tid;
    if (timer_create(CLOCK_MONOTONIC, &ev, &tid) == -1) { perror("pi_io: servo timer"); return NULL; }
    long period = 1000000000L / (cfg->servo_hz > 0 ? cfg->servo_hz : 50);
    struct itimerspec its = { .it_value = { 0, period }, .it_interval = { 0, period } };
    timer_settime(tid, 0, &its, NULL);
    struct _pulse p;
    for (;;) {
        if (MsgReceivePulse(chid, &p, sizeof p, NULL) == -1) continue;
        unsigned us = atomic_load(&servo_us);
        int64_t t0 = now_ns();
        write_pin(cfg->pin_servo, 1);
        while (now_ns() - t0 < (int64_t)us * 1000) { }
        write_pin(cfg->pin_servo, 0);
    }
    return NULL;
}

static int start_thread(void *(*fn)(void *), int prio)
{
    pthread_attr_t pa;
    pthread_attr_init(&pa);
    pthread_attr_setinheritsched(&pa, PTHREAD_EXPLICIT_SCHED);
    pthread_attr_setschedpolicy(&pa, SCHED_FIFO);
    struct sched_param sp = { .sched_priority = prio };
    pthread_attr_setschedparam(&pa, &sp);
    pthread_t th;
    return pthread_create(&th, &pa, fn, NULL);
}

static int set_gate(int gate)
{
    int us = gate ? cfg->servo_divert_us : cfg->servo_home_us;
    if (servo_pwm) return pwm_duty(cfg->pin_servo, servo_duty(us));
    atomic_store(&servo_us, (unsigned)us);
    return 0;
}

static int set_motor(int duty)   /* 0..MOTOR_RANGE */
{
    if (motor_pwm) return pwm_duty(cfg->pin_motor_pwm, (unsigned)duty);
    return write_pin(cfg->pin_motor_pwm, duty > 0);
}

#define FAIL(...) do { snprintf(err, errlen, __VA_ARGS__); return -1; } while (0)

int pi_io_open(const struct line_cfg *c, char *err, size_t errlen)
{
    cfg = c;
    gfd = open("/dev/gpio/msg", O_RDWR);
    if (gfd == -1) FAIL("open /dev/gpio/msg: %s (is rpi_gpio running? pidin -f a | grep gpio)", strerror(errno));

    /* motor first, so it is off before anything else happens. IN2 low, IN1 off.
     * On the bench the motor is an LED, driven on/off: one clean edge when it
     * goes off, for the logic analyzer. */
    if (!c->plant_bench && set_output(c->pin_motor_dir, 0) == -1)
        FAIL("motor IN2 (GPIO %d) as output: %s", c->pin_motor_dir, strerror(errno));
    motor_pwm = 0;
    if (!c->motor_onoff && !c->plant_bench) {
        /* [unverified] GPIO 19 is RP1 PWM channel 4 with its own range, so the
         * motor's frequency does not disturb the servo's (GPIO 18, channel 3) */
        if (pwm_setup(c->pin_motor_pwm, (unsigned)c->motor_pwm_hz, MOTOR_RANGE) == 0 && pwm_duty(c->pin_motor_pwm, 0) == 0)
            motor_pwm = 1;
        else
            fprintf(stderr, "pi_io: rpi_gpio refused PWM on GPIO %d (%s): the motor runs on/off\n",
                    c->pin_motor_pwm, strerror(errno));
    }
    if (!motor_pwm && set_output(c->pin_motor_pwm, 0) == -1)
        FAIL("%s (GPIO %d) as output: %s", c->plant_bench ? "motor light" : "motor IN1", c->pin_motor_pwm, strerror(errno));
    last_motor_duty = 0;

    /* gate home */
    servo_pwm = 0;
    if (!c->servo_pulse) {
        if (pwm_setup(c->pin_servo, (unsigned)c->servo_hz, SERVO_RANGE) == 0 &&
            pwm_duty(c->pin_servo, servo_duty(c->servo_home_us)) == 0)
            servo_pwm = 1;
        else
            fprintf(stderr, "pi_io: rpi_gpio refused PWM on GPIO %d (%s): lineplant times the servo pulses\n",
                    c->pin_servo, strerror(errno));
    }
    if (!servo_pwm) {
        if (set_output(c->pin_servo, 0) == -1) FAIL("servo (GPIO %d) as output: %s", c->pin_servo, strerror(errno));
        atomic_store(&servo_us, (unsigned)c->servo_home_us);
        int rc = start_thread(servo_thread, SERVO_PRIO);
        if (rc) FAIL("servo pulse thread: %s", strerror(rc));
    }
    last_gate = 0;

    /* inputs and their edge pulses (the bench has no encoder) */
    if (!c->plant_bench && input(c->pin_encoder_a) == -1)
        FAIL("encoder A (GPIO %d) as input: %s", c->pin_encoder_a, strerror(errno));
    if (input(c->pin_arrival) == -1) FAIL("arrival beam (GPIO %d) as input: %s", c->pin_arrival, strerror(errno));
    if (input(c->pin_gate_beam) == -1) FAIL("gate beam (GPIO %d) as input: %s", c->pin_gate_beam, strerror(errno));
    atomic_store(&arrival_blocked, blocked(read_pin(c->pin_arrival)));
    atomic_store(&gate_blocked, blocked(read_pin(c->pin_gate_beam)));
    ev_chid = ChannelCreate(_NTO_CHF_PRIVATE);
    ev_coid = ConnectAttach(0, 0, ev_chid, _NTO_SIDE_CHANNEL, 0);
    if (ev_chid == -1 || ev_coid == -1) FAIL("edge channel: %s", strerror(errno));
    int rc = start_thread(edge_thread, EDGE_PRIO);
    if (rc) FAIL("edge thread: %s", strerror(rc));
    if (!c->plant_bench && add_event(c->pin_encoder_a, RPI_EVENT_EDGE_RISING, EV_ENCODER) == -1)
        FAIL("encoder edge events (GPIO %d): %s", c->pin_encoder_a, strerror(errno));
    if (add_event(c->pin_arrival, RPI_EVENT_EDGE_RISING | RPI_EVENT_EDGE_FALLING, EV_ARRIVAL) == -1)
        FAIL("arrival beam edge events (GPIO %d): %s", c->pin_arrival, strerror(errno));
    if (add_event(c->pin_gate_beam, RPI_EVENT_EDGE_RISING | RPI_EVENT_EDGE_FALLING, EV_GATE) == -1)
        FAIL("gate beam edge events (GPIO %d): %s", c->pin_gate_beam, strerror(errno));

    if (c->plant_bench)
        snprintf(describe, sizeof describe, "motor light GPIO %d on/off, servo GPIO %d %s, beams GPIO %d/%d",
                 c->pin_motor_pwm, c->pin_servo, servo_pwm ? "PWM (rpi_gpio)" : "pulses timed by lineplant",
                 c->pin_arrival, c->pin_gate_beam);
    else
        snprintf(describe, sizeof describe, "motor GPIO %d %s, servo GPIO %d %s, encoder GPIO %d, beams GPIO %d/%d",
                 c->pin_motor_pwm, motor_pwm ? "PWM (rpi_gpio)" : "on/off", c->pin_servo,
                 servo_pwm ? "PWM (rpi_gpio)" : "pulses timed by lineplant", c->pin_encoder_a, c->pin_arrival,
                 c->pin_gate_beam);
    return 0;
}

void pi_io_inputs(struct pi_inputs *in)
{
    static unsigned n;
    if (++n % POLL_TICKS == 0) {
        beam_level(0, read_pin(cfg->pin_arrival));
        beam_level(1, read_pin(cfg->pin_gate_beam));
    }
    in->encoder = atomic_load(&encoder);
    in->arrival = atomic_load(&arrival_blocked);
    in->gate_beam = atomic_load(&gate_blocked);
    /* the edge count last, so its latched encoder is never older than the count */
    in->arrival_edges = atomic_load(&arrival_edges);
    in->enc_at_arrival = atomic_load(&enc_at_arrival);
    in->gate_edges = atomic_load(&gate_edges);
    in->enc_at_gate = atomic_load(&enc_at_gate);
    in->gate_edge_ns = atomic_load(&gate_edge_ns);
}

int pi_io_outputs(int motor, double duty_pct, int gate)
{
    int fails = 0;
    int duty = motor ? (int)lround(fmin(fmax(duty_pct, 0), 100) * MOTOR_RANGE / 100.0) : 0;
    if (duty != last_motor_duty) {
        if (set_motor(duty) == -1) fails++;
        else last_motor_duty = duty;
    }
    if (gate != last_gate) {
        if (set_gate(gate) == -1) fails++;
        else last_gate = gate;
    }
    return fails;
}

int pi_io_safe(void)
{
    if (gfd == -1) return 1;
    int fails = 0;
    if (set_motor(0) == -1) fails++;
    if (!cfg->plant_bench && write_pin(cfg->pin_motor_dir, 0) == -1) fails++;
    if (set_gate(0) == -1) fails++;
    last_motor_duty = fails ? -1 : 0;
    last_gate = fails ? -1 : 0;
    return fails;
}

const char *pi_io_describe(void) { return describe; }
