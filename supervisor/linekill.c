/* linekill: kill the supervised OpenPLC runtime and time how long the outputs
 * took to go safe, from the timestamps in the shared block, and say which path
 * did it: lineplant's /dev/plc close handler or the supervisor.
 *   linekill [-s KILL|TERM] [-w ms] [--brief]
 * Prints the kill -> safe-latch time: the moment the safe latch was set and the
 * motor and gate output values in the shared block were cleared. Then the time
 * the plant's next tick acted on them (in simulation, when the belt stops
 * moving). With plant = pi it also prints when lineplant had written motor off
 * and gate home to the pins. With -w it then waits up to <ms> for the restarted
 * runtime to scan and prints that time too. --brief prints the same times, one
 * short line each, "after the runtime was terminated", without pid or signal.
 * Timings are our own QEMU or Pi numbers, for internal use. */
#include "line.h"
#include <signal.h>

int main(int argc, char **argv)
{
    int sig = SIGKILL, wait_ms = 0, brief = 0;
    for (int i = 1; i < argc; i++) {
        if (!strcmp(argv[i], "--brief")) brief = 1;
        else if (!strcmp(argv[i], "-s") && i + 1 < argc) sig = !strcmp(argv[++i], "TERM") ? SIGTERM : SIGKILL;
        else if (!strcmp(argv[i], "-w") && i + 1 < argc) wait_ms = atoi(argv[++i]);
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
    int64_t safe_ns = s->safe_ns;
    int reason = s->safe_reason;
    static const char *by[] = { [SAFE_EXIT] = "supervisor, after waitpid", [SAFE_WATCHDOG] = "supervisor watchdog",
                                [SAFE_SHUTDOWN] = "supervisor shutdown", [SAFE_CRASHLOOP] = "supervisor, crash loop",
                                [SAFE_CLOSE] = "lineplant, /dev/plc close" };
    if (brief)
        printf("outputs latched safe %.3f ms after the runtime was terminated (motor %s, gate %s), by %s\n", (safe_ns - t0) / 1e6,
               s->motor_out ? "ON" : "off", s->gate_out ? "DIVERT" : "home",
               reason == SAFE_CLOSE ? "lineplant's /dev/plc close handler" : reason > 0 && reason < SAFE_CLOSE ? "the supervisor" : "?");
    else
        printf("runtime pid %d killed (signal %d): outputs safe %.3f ms later (motor %s, gate %s) by %s\n", pid, sig,
               (safe_ns - t0) / 1e6, s->motor_out ? "ON" : "off", s->gate_out ? "DIVERT" : "home",
               reason > 0 && reason <= SAFE_CLOSE ? by[reason] : "?");
    if (s->cfg.plant_pi && reason == SAFE_CLOSE) {
        while (s->pins_safe_ns < safe_ns && line_now_ns() - t0 < 100000000LL) usleep(100);
        if (s->pins_safe_ns >= safe_ns && brief)
            printf("pins written safe %.3f ms after the runtime was terminated%s\n", (s->pins_safe_ns - t0) / 1e6,
                   s->pins_safe_ok ? "" : " (rpi_gpio REFUSED a write)");
        else if (s->pins_safe_ns >= safe_ns)
            printf("pins written safe %.3f ms after the kill (rpi_gpio %s every write)\n", (s->pins_safe_ns - t0) / 1e6,
                   s->pins_safe_ok ? "accepted" : "REFUSED one or more of");
        else printf("pins NOT written by lineplant within 100 ms\n");
    }
    while (s->safe_applied_ns < safe_ns && line_now_ns() - t0 < 100000000LL) usleep(100);
    if (s->safe_applied_ns >= safe_ns && brief)
        printf("%s %.3f ms after the runtime was terminated, at the next 1 ms tick\n",
               s->cfg.plant_pi ? "plant tick ran with motor off" : "simulated belt stopped", (s->safe_applied_ns - t0) / 1e6);
    else if (s->safe_applied_ns >= safe_ns)
        printf("%s %.3f ms after the kill, by the plant's first 1 ms tick after the latch\n",
               s->cfg.plant_pi ? "plant tick ran with motor off and gate home" : "simulated belt stopped (motor off applied)",
               (s->safe_applied_ns - t0) / 1e6);
    else printf("plant tick did NOT apply the safe state within 100 ms\n");
    if (!wait_ms) return 0;
    while (line_now_ns() - t0 < (int64_t)wait_ms * 1000000LL) {
        if (s->child_pid > 0 && s->child_pid != pid && s->running_ns > t0) {
            if (brief) printf("runtime restarted, scanning %.0f ms after the runtime was terminated\n", (s->running_ns - t0) / 1e6);
            else printf("runtime restarted as pid %d, scanning %.1f ms after the kill\n", s->child_pid, (s->running_ns - t0) / 1e6);
            return 0;
        }
        usleep(1000);
    }
    printf("runtime not scanning again within %d ms\n", wait_ms);
    return 1;
}
