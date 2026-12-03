/* linekill: kill the supervised OpenPLC runtime and time the supervisor's
 * response from its own timestamps in the shared block.
 *   linekill [-s KILL|TERM] [-w ms]
 * Prints the fault -> outputs-safe time. With -w it then waits up to <ms> for
 * the restarted runtime to scan and prints that time too. Timings are our own
 * QEMU or Pi numbers, for internal use. */
#include "line.h"
#include <signal.h>

int main(int argc, char **argv)
{
    int sig = SIGKILL, wait_ms = 0;
    for (int i = 1; i + 1 < argc; i += 2) {
        if (!strcmp(argv[i], "-s")) sig = !strcmp(argv[i + 1], "TERM") ? SIGTERM : SIGKILL;
        else if (!strcmp(argv[i], "-w")) wait_ms = atoi(argv[i + 1]);
    }
    struct line_state *s = line_map(0);
    if (!s) return 1;
    pid_t pid = s->child_pid;
    if (pid <= 0 || s->plc_state != PLC_RUNNING) { printf("no running runtime under the supervisor\n"); return 1; }
    uint32_t sc = s->safe_count;
    int64_t t0 = line_now_ns();
    if (kill(pid, sig) == -1) { perror("kill"); return 1; }
    while (s->safe_count == sc && line_now_ns() - t0 < 2000000000LL) usleep(100);
    if (s->safe_count == sc) { printf("runtime pid %d killed: outputs NOT forced safe within 2 s\n", pid); return 1; }
    printf("runtime pid %d killed (signal %d): outputs safe %.3f ms later (motor %s, gate %s)\n", pid, sig,
           (s->safe_ns - t0) / 1e6, s->motor_out ? "ON" : "off", s->gate_out ? "DIVERT" : "home");
    if (!wait_ms) return 0;
    while (line_now_ns() - t0 < (int64_t)wait_ms * 1000000LL) {
        if (s->child_pid > 0 && s->child_pid != pid && s->running_ns > t0) {
            printf("runtime restarted as pid %d, scanning %.1f ms after the kill\n", s->child_pid, (s->running_ns - t0) / 1e6);
            return 0;
        }
        usleep(1000);
    }
    printf("runtime not scanning again within %d ms\n", wait_ms);
    return 1;
}
