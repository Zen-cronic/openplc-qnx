// SPDX-License-Identifier: GPL-3.0-only
// Conveyor I/O plugin for OpenPLC Runtime v4 on QNX (native plugin ABI, plugin_types.h).
//
// Opens /dev/plc, the resource manager lineplant serves, claims the outputs and,
// every scan, swaps the I/O with two devctl() messages (include/plcdev.h):
//   cycle_start: DCMD_PLC_INPUTS   %IX0.0 arrival beam, %IX0.1 gate beam,
//                                  %IX0.2 run switch, %ID0 encoder counts
//   cycle_end:   DCMD_PLC_OUTPUTS  %QX0.0 belt motor, %QX0.1 gate (divert), with
//                                  the scan timing the HMI shows
// init / start_loop / stop_loop send DCMD_PLC_REPORT (PLC state and program).
// The runtime never maps the line's shared block. Because this connection owns
// the outputs, the runtime's death closes it and lineplant puts the outputs in
// their safe state at once (plant/lineplant.c, io_close).
//
// The fd is opened O_CLOEXEC and never dup()ed: a shared OCB would delay the
// close until the last holder closed it.
//
// QNX_IO_DEVCTL=0 in the runtime's environment brings back the old path: the
// plugin maps the shared block and reads and writes it directly.
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

#include "line.h"
#include "plcdev.h"
#include "plugin_types.h"   /* openplc-runtime core/src/drivers, from scripts/fetch-upstream.sh */

/* The runtime frees the args struct after init() returns: keep a copy. */
static plugin_runtime_args_t A;
static int use_devctl = 1;
static int fd = -1;                 /* /dev/plc, devctl path */
static struct line_state *s;        /* shared block, QNX_IO_DEVCTL=0 path */
static int running;
static int64_t t_start, t_prev;
static double period_ns;
static uint32_t overruns;
static int warned, warm;

/* devctl path: open and claim /dev/plc once; retried each scan while it fails. */
static int dev_open(void)
{
    if (fd >= 0) return 0;
    fd = open(LINE_DEV, O_RDWR | O_CLOEXEC);
    if (fd >= 0 && devctl(fd, DCMD_PLC_CLAIM, NULL, 0, NULL) != EOK) {
        close(fd);
        fd = -1;
    }
    if (fd < 0) {
        if (!warned++) A.log_error("[CONVEYOR] cannot claim %s (is lineplant running?)", LINE_DEV);
        return -1;
    }
    warned = 0;
    A.log_info("[CONVEYOR] claimed the outputs on %s (devctl)", LINE_DEV);
    return 0;
}

static void dev_failed(const char *what, int rc)
{
    if (!warned++) A.log_error("[CONVEYOR] %s on %s failed: %s; reopening", what, LINE_DEV, strerror(rc));
    close(fd);
    fd = -1;
}

/* old path: map the shared block */
static int shm_attach(void)
{
    if (s) return 0;
    s = line_map(0);
    if (!s) {
        if (!warned++) A.log_error("[CONVEYOR] %s not found (is lineplant running?)", LINE_SHM);
        return -1;
    }
    warned = 0;
    return 0;
}

/* The runtime loads ./build/libplc_<name>.so; <name> is the program. */
static void report(int state, int reset_stats)
{
    struct plc_dev_report r = { .state = state, .reset_stats = reset_stats };
    DIR *d = opendir("build");
    struct dirent *e;
    while (d && (e = readdir(d))) {
        size_t n = strlen(e->d_name);
        if (n > 10 && !strncmp(e->d_name, "libplc_", 7) && !strcmp(e->d_name + n - 3, ".so")) {
            size_t len = n - 10 < sizeof r.program - 1 ? n - 10 : sizeof r.program - 1;
            memcpy(r.program, e->d_name + 7, len);
            r.program[len] = 0;
            break;
        }
    }
    if (d) closedir(d);

    if (use_devctl) {
        if (dev_open()) return;
        int rc = devctl(fd, DCMD_PLC_REPORT, &r, sizeof r, NULL);
        if (rc != EOK) dev_failed("report", rc);
        return;
    }
    if (shm_attach()) return;
    int changed = s->plc_state != state || strcmp(s->program, r.program);
    if (state != PLC_RUNNING) { s->plc_motor_cmd = 0; s->plc_gate_cmd = 0; }
    if (reset_stats) { s->overruns = 0; s->plc_scans = 0; }
    memcpy(s->program, r.program, sizeof s->program);
    s->plc_pid = getpid();
    s->plc_state = state;
    if (changed && state == PLC_RUNNING)
        line_event(s, "plc", "PLC running program %s", r.program);
    else if (changed)
        line_event(s, "plc", "PLC %s", plc_state_name(state));
}

int init(void *args)
{
    if (!args) return -1;
    memcpy(&A, args, sizeof A);
    const char *v = getenv("QNX_IO_DEVCTL");
    use_devctl = !(v && !strcmp(v, "0"));
    if (!use_devctl) A.log_info("[CONVEYOR] devctl exchange off (QNX_IO_DEVCTL=0), using the shared block");
    report(PLC_TRANSITIONING, 0);
    A.log_info("[CONVEYOR] init: %s, base tick %llu ns", use_devctl ? LINE_DEV : LINE_SHM,
               (unsigned long long)A.base_tick_ns);
    return 0;
}

int start_loop(void)
{
    running = 1;
    t_prev = 0;
    period_ns = 0;
    overruns = 0;
    warm = 0;
    report(PLC_RUNNING, 1);
    A.log_info("[CONVEYOR] started");
    return 0;
}

void stop_loop(void)
{
    running = 0;
    report(PLC_STOPPED, 0);   /* a stopped PLC drives nothing */
    A.log_info("[CONVEYOR] stopped, outputs off");
}

void cleanup(void)
{
    running = 0;
    if (fd >= 0) close(fd);
    fd = -1;
    if (s) munmap(s, sizeof *s);
    s = NULL;
}

void cycle_start(void)
{
    if (!running) return;
    struct plc_dev_inputs in;
    if (use_devctl) {
        if (dev_open()) return;
        int rc = devctl(fd, DCMD_PLC_INPUTS, &in, sizeof in, NULL);
        if (rc != EOK) { dev_failed("inputs", rc); return; }
    } else {
        if (shm_attach()) return;
        in = (struct plc_dev_inputs){ .arrival = s->arrival, .gate_beam = s->gate_beam,
                                      .run_switch = s->run_switch, .encoder = s->encoder, .stall_ms = s->stall_ms };
        if (s->stall_ms > 0) s->stall_ms = 0;
    }
    int64_t t = line_now_ns();
    if (t_prev) {
        double dt = (double)(t - t_prev);
        /* the measured period (A.base_tick_ns is not the task period on this runtime) */
        if (warm > 20 && dt > 1.5 * period_ns) overruns++;
        else period_ns = period_ns ? period_ns + (dt - period_ns) / 32 : dt;
        warm++;
    }
    t_prev = t;
    t_start = t;
    if (A.bool_input[0][0]) *A.bool_input[0][0] = (IEC_BOOL)in.arrival;
    if (A.bool_input[0][1]) *A.bool_input[0][1] = (IEC_BOOL)in.gate_beam;
    if (A.bool_input[0][2]) *A.bool_input[0][2] = (IEC_BOOL)in.run_switch;
    if (A.dint_input[0]) *A.dint_input[0] = in.encoder;

    /* test hook (echo stall=<ms> > /dev/plc): this scan runs away at the task's priority */
    if (in.stall_ms > 0) {
        int64_t end = line_now_ns() + (int64_t)in.stall_ms * 1000000LL;
        while (line_now_ns() < end) { }
    }
}

void cycle_end(void)
{
    if (!running) return;
    int64_t t = line_now_ns();
    struct plc_dev_outputs o = {
        .motor = A.bool_output[0][0] ? (*A.bool_output[0][0] != 0) : 0,
        .gate = A.bool_output[0][1] ? (*A.bool_output[0][1] != 0) : 0,
        .scan_period_us = (uint32_t)(period_ns / 1000),
        .last_scan_us = (uint32_t)((t - t_start) / 1000),
        .overruns = overruns,
    };
    if (use_devctl) {
        if (fd < 0) return;
        int rc = devctl(fd, DCMD_PLC_OUTPUTS, &o, sizeof o, NULL);
        if (rc != EOK) dev_failed("outputs", rc);
        return;
    }
    if (!s) return;
    s->plc_motor_cmd = o.motor;
    s->plc_gate_cmd = o.gate;
    s->scan_period_us = o.scan_period_us;
    s->last_scan_us = o.last_scan_us;
    s->overruns = o.overruns;
    s->plc_scans++;
    s->plc_last_scan_ns = t;
}
