// SPDX-License-Identifier: GPL-3.0-only
// Test I/O plugin for OpenPLC Runtime v4 (native plugin ABI, plugin_types.h).
//
// Plays a list of input changes into the PLC's input image, each at a given
// scan, and records every listed output after every scan. Used only by
// third-party/run.sh; the line never loads it. Builds for QNX and Linux.
//
// The plugin's config file (plugins.conf, field 5) is the play list:
//   out <path>                 where to write the recording
//   scans <n>                  how many scans to record
//   rec <address>              record this address (QX0.0, QW3, MD0 ...), one per line
//   set <scan> <address> <v>   from this scan on, the address holds v (sorted by scan)
//
// cycle_start runs before the program's scan and cycle_end after it, when its
// outputs are in the image, so row n holds the outputs scan n computed from the
// inputs set at scan n. OpenPLC gives scan n the time n * period, so timers are
// exact in scans. A scan that gets no cycle_end (an overrun) leaves its row
// marked missing, and the checker fails it.
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "plugin_types.h"   /* openplc-runtime core/src/drivers, from scripts/fetch-upstream.sh */

#define MAX_REC 128
#define MAX_SET 4096
#define MAX_SCANS 200000

struct addr { char area, size; int idx, bit; char text[16]; };
struct set { long scan; struct addr a; unsigned long long v; };

static plugin_runtime_args_t A;      /* the runtime frees its struct after init(): keep a copy */
static struct addr rec[MAX_REC];
static struct set sets[MAX_SET];
static int n_rec, n_set, next_set;
static long scans, scan = -1;
static unsigned long long *rows;     /* scans * n_rec */
static unsigned char *seen;
static char out_path[256];
static int ready, running, written;

static int parse_addr(const char *s, struct addr *a)
{
    int n = 0;
    memset(a, 0, sizeof *a);
    if (strlen(s) >= sizeof a->text) return -1;
    strcpy(a->text, s);
    if (!strchr("IQM", s[0]) || !strchr("XBWDL", s[1]) || !s[0] || !s[1]) return -1;
    a->area = s[0];
    a->size = s[1];
    if (a->size == 'X') {
        if (sscanf(s + 2, "%d.%d%n", &a->idx, &a->bit, &n) != 2 || s[2 + n] || a->bit < 0 || a->bit > 7) return -1;
    } else if (sscanf(s + 2, "%d%n", &a->idx, &n) != 1 || s[2 + n]) return -1;
    return a->idx < 0 || a->idx >= A.buffer_size ? -1 : 0;
}

/* Journal type numbers: plugin_types.h, "Buffer type values". */
static int put(const struct addr *a, unsigned long long v)
{
    int area = a->area == 'I' ? 0 : a->area == 'Q' ? 1 : 2;
    switch (a->size) {
    case 'X': return A.journal_write_bool(area, a->idx, a->bit, v != 0);
    case 'B': return area == 2 ? -1 : A.journal_write_byte(3 + area, a->idx, (int)v);
    case 'W': return A.journal_write_int(5 + area, a->idx, (int)v);
    case 'D': return A.journal_write_dint(8 + area, a->idx, (unsigned)v);
    default:  return A.journal_write_lint(11 + area, a->idx, v);
    }
}

#define AREA(i, q, m) (a->area == 'I' ? (i) : a->area == 'Q' ? (q) : (m))
static unsigned long long get(const struct addr *a)
{
    switch (a->size) {
    case 'X': { IEC_BOOL *p = AREA(A.bool_input, A.bool_output, A.bool_memory)[a->idx][a->bit]; return p ? *p != 0 : 0; }
    case 'B': { IEC_BYTE *p = a->area == 'I' ? A.byte_input[a->idx] : a->area == 'Q' ? A.byte_output[a->idx] : NULL; return p ? *p : 0; }
    case 'W': { IEC_UINT *p = AREA(A.int_input, A.int_output, A.int_memory)[a->idx]; return p ? *p : 0; }
    case 'D': { IEC_UDINT *p = AREA(A.dint_input, A.dint_output, A.dint_memory)[a->idx]; return p ? *p : 0; }
    default:  { IEC_ULINT *p = AREA(A.lint_input, A.lint_output, A.lint_memory)[a->idx]; return p ? *p : 0; }
    }
}

static int load_playlist(const char *path)
{
    char line[320], word[32], ad[32];
    FILE *f = fopen(path, "r");
    if (!f) { A.log_error("[TRACE] cannot open %s: %s", path, strerror(errno)); return -1; }
    n_rec = n_set = next_set = 0;
    scans = 0;
    out_path[0] = 0;
    int bad = 0, ln = 0;
    while (!bad && fgets(line, sizeof line, f)) {
        long at; unsigned long long v;
        ln++;
        if (sscanf(line, "%31s", word) != 1) continue;
        if (!strcmp(word, "out")) bad = sscanf(line, "out %255s", out_path) != 1;
        else if (!strcmp(word, "scans")) bad = sscanf(line, "scans %ld", &scans) != 1 || scans < 1 || scans > MAX_SCANS;
        else if (!strcmp(word, "rec")) bad = n_rec == MAX_REC || sscanf(line, "rec %31s", ad) != 1 || parse_addr(ad, &rec[n_rec++]);
        else if (!strcmp(word, "set")) {
            bad = n_set == MAX_SET || sscanf(line, "set %ld %31s %llu", &at, ad, &v) != 3 || parse_addr(ad, &sets[n_set].a);
            if (!bad) { sets[n_set].scan = at; sets[n_set++].v = v; }
        } else bad = 1;
    }
    fclose(f);
    if (bad || !scans || !n_rec || !out_path[0]) { A.log_error("[TRACE] bad play list %s near line %d", path, ln); return -1; }
    return 0;
}

static void write_recording(void)
{
    char tmp[270];
    snprintf(tmp, sizeof tmp, "%s.part", out_path);
    FILE *f = fopen(tmp, "w");
    if (!f) { A.log_error("[TRACE] cannot write %s: %s", tmp, strerror(errno)); return; }
    fprintf(f, "scan");
    for (int i = 0; i < n_rec; i++) fprintf(f, " %s", rec[i].text);
    fprintf(f, "\n");
    for (long s = 0; s < scans; s++) {
        fprintf(f, "%ld", s);
        for (int i = 0; i < n_rec; i++) {
            if (seen[s] == 1) fprintf(f, " %llu", rows[s * n_rec + i]);
            else fprintf(f, " missing");
        }
        fprintf(f, "\n");
    }
    if (fclose(f) || rename(tmp, out_path)) A.log_error("[TRACE] cannot finish %s: %s", out_path, strerror(errno));
    else A.log_info("[TRACE] recorded %ld scans to %s", scans, out_path);
}

static void release(void)
{
    free(rows); free(seen);
    rows = NULL; seen = NULL;
    ready = running = 0;
}

int init(void *args)
{
    if (!args) return -1;
    memcpy(&A, args, sizeof A);
    release();
    scan = -1;
    written = 0;
    if (load_playlist(A.plugin_specific_config_file_path)) return 0;   /* stay loaded, record nothing */
    rows = calloc((size_t)scans * n_rec, sizeof *rows);
    seen = calloc((size_t)scans, 1);
    ready = rows && seen;
    A.log_info("[TRACE] %ld scans, %d outputs recorded, %d input changes", scans, n_rec, n_set);
    return 0;
}

int start_loop(void) { running = ready; return 0; }
void stop_loop(void) { running = 0; }
void cleanup(void) { release(); }

void cycle_start(void)
{
    if (!running) return;
    scan++;
    while (next_set < n_set && sets[next_set].scan <= scan) {
        if (put(&sets[next_set].a, sets[next_set].v)) A.log_error("[TRACE] cannot set %s", sets[next_set].a.text);
        next_set++;
    }
}

void cycle_end(void)
{
    if (!running || scan < 0) return;
    if (scan < scans) {
        A.image_lock();
        for (int i = 0; i < n_rec; i++) rows[scan * n_rec + i] = get(&rec[i]);
        A.image_unlock();
        seen[scan]++;
    } else if (!written) {
        written = 1;
        write_recording();
    }
}
