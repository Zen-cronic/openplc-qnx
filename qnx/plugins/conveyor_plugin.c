// SPDX-License-Identifier: GPL-3.0-only
// Conveyor I/O plugin for OpenPLC Runtime v4 on QNX (native plugin ABI, plugin_types.h).
//
// Maps the line's shared I/O block (include/line.h, owned by lineplant) and,
// every scan:
//   cycle_start: %IX0.0 arrival beam, %IX0.1 gate beam, %IX0.2 run switch,
//                %ID0 encoder counts  <- the block
//   cycle_end:   %QX0.0 belt motor, %QX0.1 gate (divert) -> the block, with a
//                heartbeat and the scan timing the HMI shows
// init / start_loop / stop_loop report the PLC state and the loaded program.
// lineplant applies the outputs to the actuators unless the supervisor holds
// them safe.
#include <dirent.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

#include "line.h"
#include "plugin_types.h"   /* openplc-runtime core/src/drivers, from scripts/fetch-upstream.sh */

/* The runtime frees the args struct after init() returns: keep a copy. */
static plugin_runtime_args_t A;
static struct line_state *s;
static int running;
static int64_t t_start, t_prev;
static double period_ns;
static int warned, warm;

static int attach(void)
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
static void report(int state)
{
    if (attach()) return;
    char program[sizeof s->program] = "";
    DIR *d = opendir("build");
    struct dirent *e;
    while (d && (e = readdir(d))) {
        size_t n = strlen(e->d_name);
        if (n > 10 && !strncmp(e->d_name, "libplc_", 7) && !strcmp(e->d_name + n - 3, ".so")) {
            size_t len = n - 10 < sizeof program - 1 ? n - 10 : sizeof program - 1;
            memcpy(program, e->d_name + 7, len);
            program[len] = 0;
            break;
        }
    }
    if (d) closedir(d);
    int changed = s->plc_state != state || strcmp(s->program, program);
    if (state != PLC_RUNNING) { s->plc_motor_cmd = 0; s->plc_gate_cmd = 0; }
    memcpy(s->program, program, sizeof program);
    s->plc_pid = getpid();
    s->plc_state = state;
    if (changed && state == PLC_RUNNING)
        line_event(s, "plc", "PLC running program %s", program);
    else if (changed)
        line_event(s, "plc", "PLC %s", plc_state_name(state));
}

int init(void *args)
{
    if (!args) return -1;
    memcpy(&A, args, sizeof A);
    report(PLC_TRANSITIONING);
    A.log_info("[CONVEYOR] init: %s, base tick %llu ns", LINE_SHM, (unsigned long long)A.base_tick_ns);
    return 0;
}

int start_loop(void)
{
    running = 1;
    t_prev = 0;
    period_ns = 0;
    warm = 0;
    if (s) { s->overruns = 0; s->plc_scans = 0; }
    report(PLC_RUNNING);
    A.log_info("[CONVEYOR] started");
    return 0;
}

void stop_loop(void)
{
    running = 0;
    report(PLC_STOPPED);   /* a stopped PLC drives nothing */
    A.log_info("[CONVEYOR] stopped, outputs off");
}

void cleanup(void)
{
    running = 0;
    if (s) munmap(s, sizeof *s);
    s = NULL;
}

void cycle_start(void)
{
    if (!running || attach()) return;
    int64_t t = line_now_ns();
    if (t_prev) {
        double dt = (double)(t - t_prev);
        /* the measured period (A.base_tick_ns is not the task period on this runtime) */
        if (warm > 20 && dt > 1.5 * period_ns) s->overruns++;
        else period_ns = period_ns ? period_ns + (dt - period_ns) / 32 : dt;
        warm++;
    }
    t_prev = t;
    t_start = t;
    if (A.bool_input[0][0]) *A.bool_input[0][0] = (IEC_BOOL)s->arrival;
    if (A.bool_input[0][1]) *A.bool_input[0][1] = (IEC_BOOL)s->gate_beam;
    if (A.bool_input[0][2]) *A.bool_input[0][2] = (IEC_BOOL)s->run_switch;
    if (A.dint_input[0]) *A.dint_input[0] = s->encoder;

    /* test hook (echo stall=<ms> > /dev/plc): this scan runs away at the task's priority */
    int stall = s->stall_ms;
    if (stall > 0) {
        s->stall_ms = 0;
        int64_t end = line_now_ns() + (int64_t)stall * 1000000LL;
        while (line_now_ns() < end) { }
    }
}

void cycle_end(void)
{
    if (!running || !s) return;
    s->plc_motor_cmd = A.bool_output[0][0] ? (*A.bool_output[0][0] != 0) : 0;
    s->plc_gate_cmd = A.bool_output[0][1] ? (*A.bool_output[0][1] != 0) : 0;
    int64_t t = line_now_ns();
    s->scan_period_us = (uint32_t)(period_ns / 1000);
    s->last_scan_us = (uint32_t)((t - t_start) / 1000);
    s->plc_scans++;
    s->plc_last_scan_ns = t;
}
