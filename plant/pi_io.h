/* lineplant's Raspberry Pi 5 I/O backend (plant = pi and plant = bench), in plant/pi_io.c.
 *
 * Every pin goes through QNX's rpi_gpio resource manager, which the Pi 5 quick
 * start image runs at /dev/gpio: one connection to /dev/gpio/msg, _IO_MSG
 * messages for setup, reads, writes and PWM, and a registered sigevent pulse
 * per input edge. lineplant is the only process that writes these pins.
 *
 * plant = bench (the bench rig) uses the same backend without the encoder and the
 * DRV8871's IN2: the motor output drives an LED on/off, and the beams are read
 * but only start or log simulated boxes (plant/lineplant.c, bench_tick).
 *
 * Built only with PLANT_PI (the aarch64le build, qnx/common.mk). Without it the
 * stubs below make plant = pi and plant = bench fail at start with a clear message. */
#ifndef OPENPLC_QNX_PI_IO_H
#define OPENPLC_QNX_PI_IO_H

#include "line.h"

struct pi_inputs {
    uint32_t encoder;               /* encoder channel A rising edges since start */
    int      arrival, gate_beam;    /* 1 = a box blocks the beam */
    uint32_t arrival_edges;         /* times the arrival beam went blocked */
    uint32_t gate_edges;            /* times the gate beam went blocked */
    uint32_t enc_at_arrival;        /* encoder when the arrival beam last went blocked */
    uint32_t enc_at_gate;           /* encoder when the gate beam last went blocked */
    int64_t  gate_edge_ns;          /* when the gate beam last went blocked */
};

#ifdef PLANT_PI
/* Open /dev/gpio/msg, set up the pins and start the edge thread. Returns 0, or
 * -1 with the reason in err. Outputs start safe: motor off, gate home. With
 * c->plant_bench: no encoder, no IN2, and the motor pin is a plain on/off output
 * (the LED). */
int  pi_io_open(const struct line_cfg *c, char *err, size_t errlen);
/* A snapshot of the inputs. Called from the 1 ms tick; every 10th call also
 * reads the beam levels, in case an edge pulse was lost. */
void pi_io_inputs(struct pi_inputs *in);
/* Drive the outputs. Writes only what changed. Returns the number of refused writes. */
int  pi_io_outputs(int motor, double duty_pct, int gate);
/* Motor off and gate home, written now, whatever was written before. Returns the
 * number of refused writes (0 = all reached rpi_gpio). Safe to call from a
 * signal handler: it only sends messages. */
int  pi_io_safe(void);
/* What the backend is driving, in one line (for cat /dev/plc). */
const char *pi_io_describe(void);
#else
static inline int pi_io_open(const struct line_cfg *c, char *err, size_t errlen)
{
    (void)c;
    snprintf(err, errlen, "this lineplant was built without the Pi backend (PLANT_PI=0, or not aarch64le)");
    return -1;
}
static inline void pi_io_inputs(struct pi_inputs *in) { memset(in, 0, sizeof *in); }
static inline int pi_io_outputs(int motor, double duty_pct, int gate) { (void)motor; (void)duty_pct; (void)gate; return 0; }
static inline int pi_io_safe(void) { return 0; }
static inline const char *pi_io_describe(void) { return "not built"; }
#endif

#endif
