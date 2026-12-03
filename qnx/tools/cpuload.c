// SPDX-License-Identifier: GPL-3.0-only
// cpuload: keep every CPU busy at a low priority for a fixed time, then exit.
//   cpuload [priority=9] [threads=<CPUs>] [seconds=60]
// One SCHED_RR thread per CPU spins over a 4 MB buffer, so the caches are
// dirtied too. The default priority 9 sits just below the shell and sshd (10),
// so the target stays reachable, and far below OpenPLC's scan task (FIFO 48).
#include <pthread.h>
#include <sched.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/syspage.h>
#include <time.h>
#include <unistd.h>

static int prio, secs;

static int64_t now_ns(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (int64_t)ts.tv_sec * 1000000000LL + ts.tv_nsec;
}

static void *spin(void *arg)
{
    (void)arg;
    struct sched_param sp = { .sched_priority = prio };
    pthread_setschedparam(pthread_self(), SCHED_RR, &sp);
    size_t sz = 4u << 20;
    volatile char *buf = malloc(sz);
    if (!buf) return NULL;
    int64_t end = now_ns() + (int64_t)secs * 1000000000LL;
    unsigned x = 1;
    while (now_ns() < end)
        for (int i = 0; i < 4096; i++) { x = x * 1103515245u + 12345u; buf[x % sz] += (char)x; }
    return NULL;
}

int main(int argc, char **argv)
{
    prio = argc > 1 ? atoi(argv[1]) : 9;
    int n = argc > 2 ? atoi(argv[2]) : 0;   /* 0: one per CPU */
    secs = argc > 3 ? atoi(argv[3]) : 60;
    if (n < 1) n = (int)_syspage_ptr->num_cpu;
    if (n > 64) n = 64;
    printf("cpuload: %d threads at SCHED_RR %d for %d s\n", n, prio, secs);
    fflush(stdout);
    pthread_t th[64];
    for (int i = 0; i < n; i++) pthread_create(&th[i], NULL, spin, NULL);
    for (int i = 0; i < n; i++) pthread_join(th[i], NULL);
    return 0;
}
