// SPDX-License-Identifier: GPL-3.0-only
// QNX I/O plugin for OpenPLC Runtime v4 (native plugin ABI, plugin_types.h).
//
// Each scan: cycle_start reads one digital input from QNXIO_IN (a file or a
// resource-manager node, default /data/plc/run/in0; "1" = on) into %IX0.0,
// and cycle_end writes %QX0.0 to QNXIO_OUT (default /data/plc/run/out0) and
// logs every change of input or output with the scan number.
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

#include "plugin_types.h"   /* openplc-runtime core/src/drivers, from scripts/fetch-upstream.sh */

/* The runtime frees the args struct after init() returns: keep a copy. */
static plugin_runtime_args_t g_args_copy;
static plugin_runtime_args_t *g_args = &g_args_copy;
static const char *g_in  = "/data/plc/run/in0";
static const char *g_out = "/data/plc/run/out0";
static int g_running;
static unsigned long g_scan;
static int g_last_in = -1, g_last_out = -1;

static double now_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return ts.tv_sec * 1e3 + ts.tv_nsec / 1e6;
}

static int read_input(void)
{
    char c = '0';
    int fd = open(g_in, O_RDONLY);
    if (fd < 0) return 0;
    if (read(fd, &c, 1) != 1) c = '0';
    close(fd);
    return c == '1';
}

static void write_output(int v)
{
    int fd = open(g_out, O_WRONLY); /* resource-manager node, or an existing file */
    if (fd < 0) fd = open(g_out, O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (fd < 0) return;
    char buf[2] = { v ? '1' : '0', '\n' };
    (void)!write(fd, buf, 2);
    close(fd);
}

int init(void *args)
{
    if (!args) return -1;
    memcpy(&g_args_copy, args, sizeof(g_args_copy));
    if (getenv("QNXIO_IN")) g_in = getenv("QNXIO_IN");
    if (getenv("QNXIO_OUT")) g_out = getenv("QNXIO_OUT");
    g_args->log_info("[QNXIO] init: %%IX0.0 <- %s, %%QX0.0 -> %s", g_in, g_out);
    return 0;
}

int start_loop(void) { g_running = 1; g_args->log_info("[QNXIO] started"); return 0; }
void stop_loop(void)  { g_running = 0; g_args->log_info("[QNXIO] stopped"); }
void cleanup(void)    { g_running = 0; }

void cycle_start(void)
{
    if (!g_running || !g_args->bool_input[0][0]) return;
    g_scan++;
    int in = read_input();
    *g_args->bool_input[0][0] = (IEC_BOOL)in;
    if (in != g_last_in)
    {
        g_args->log_info("[QNXIO] scan %lu t=%.1fms input %%IX0.0 = %d", g_scan, now_ms(), in);
        g_last_in = in;
    }
}

void cycle_end(void)
{
    if (!g_running || !g_args->bool_output[0][0]) return;
    int out = *g_args->bool_output[0][0] ? 1 : 0;
    if (out != g_last_out)
    {
        g_args->log_info("[QNXIO] scan %lu t=%.1fms output %%QX0.0 = %d", g_scan, now_ms(), out);
        write_output(out);
        g_last_out = out;
    }
}
