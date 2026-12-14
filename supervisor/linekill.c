/* linekill: kill the supervised OpenPLC runtime and time how long the outputs
 * took to go safe, from the timestamps in the shared block, and say which path
 * did it: lineplant's /dev/plc close handler or the supervisor.
 *   linekill [-s KILL|TERM|ABRT|SEGV|BUS|ILL|FPE|STOP] [-t ms] [-w ms] [-g ms [-G ms]] [-m] [--brief]
 * -s ABRT, SEGV, BUS, ILL or FPE sends a signal whose default action ends the process
 * abnormally (with a core file when the runtime's core limit and dumper allow one), the
 * same signals a real crash delivers; -t sets how long to wait for the safe latch
 * (default 2000 ms). -s STOP freezes the runtime instead (a hung runtime): its scans stop,
 * the supervisor's watchdog terminates it and the time to the latch is that watchdog's.
 * Prints the kill -> safe-latch time: the moment the safe latch was set and the
 * motor and gate output values in the shared block were cleared. Then the time
 * the plant's next tick acted on them (in simulation, when the belt stops
 * moving). With plant = pi or bench it also prints when lineplant had written motor off
 * and gate closed to the pins (the servo's closed pulse, commanded, not sensed). With -w it then waits up to <ms> for the restarted
 * runtime to scan and prints that time too. --brief prints the same times, one
 * short line each, "after the runtime was terminated", without pid or signal.
 * -g <ms> waits up to <ms> for the PLC to have the gate out (a box being
 * diverted), then until the gate has been out for -G <ms> (default 120), and
 * kills then, so the close path has to close the gate. The wait lets the
 * servo leave the closed position first: its pulse width changes once per 20 ms frame, and the
 * rungs hold the gate out for gate_hold_ms (200). -G 0 kills as soon as the gate
 * is seen out. With no gate out in the -g time, or a gate closed again before -G,
 * it kills nothing. -m (Pi build only) raises the marker pin, pin_marker in
 * line.conf, just before the kill and lowers it at the end: a logic analyzer
 * triggered on it shows the kill and the pin edges on one time base (docs/raspberry-pi.md,
 * "Logic analyzer").
 * Timings are our own QEMU or Pi numbers, for internal use. */
#include "line.h"
#include <signal.h>

#ifdef PLANT_PI
#include <sys/neutrino.h>
#include <sys/iomsg.h>
#include <sys/rpi_gpio.h>
static int gfd = -1;
static int marker_write(int gpio, unsigned subtype, unsigned value)
{
    rpi_gpio_msg_t m = { .hdr.type = _IO_MSG, .hdr.subtype = subtype, .hdr.mgrid = RPI_GPIO_IOMGR,
                         .gpio = (unsigned)gpio, .value = value };
    return MsgSend(gfd, &m, sizeof m, NULL, 0) == -1 ? -1 : 0;
}
/* The marker pin as an output, low. Returns 0, or -1 with errno. */
static int marker_open(int gpio)
{
    gfd = open("/dev/gpio/msg", O_RDWR);
    if (gfd == -1) return -1;
    if (marker_write(gpio, RPI_GPIO_SET_SELECT, RPI_GPIO_FUNC_OUT) == -1) return -1;
    return marker_write(gpio, RPI_GPIO_WRITE, 0);
}
static int marker_set(int gpio, int level) { return marker_write(gpio, RPI_GPIO_WRITE, level ? 1 : 0); }
#else
static int marker_open(int gpio) { (void)gpio; errno = ENOTSUP; return -1; }
static int marker_set(int gpio, int level) { (void)gpio; (void)level; return -1; }
#endif

int main(int argc, char **argv)
{
    double out_ms = -1;   /* how long the gate had been out at the kill (-g), printed after the times */
    int sig = SIGKILL, latch_ms = 2000, wait_ms = 0, brief = 0, gate_ms = 0, dwell_ms = 120, marker = 0;
    for (int i = 1; i < argc; i++) {
        if (!strcmp(argv[i], "--brief")) brief = 1;
        else if (!strcmp(argv[i], "-m")) marker = 1;
        else if (!strcmp(argv[i], "-g") && i + 1 < argc) gate_ms = atoi(argv[++i]);
        else if (!strcmp(argv[i], "-G") && i + 1 < argc) dwell_ms = atoi(argv[++i]);
        else if (!strcmp(argv[i], "-s") && i + 1 < argc) {
            const char *n = argv[++i];
            sig = !strcmp(n, "TERM") ? SIGTERM : !strcmp(n, "ABRT") ? SIGABRT : !strcmp(n, "SEGV") ? SIGSEGV
                : !strcmp(n, "BUS") ? SIGBUS : !strcmp(n, "ILL") ? SIGILL : !strcmp(n, "FPE") ? SIGFPE : !strcmp(n, "STOP") ? SIGSTOP : SIGKILL;
        }
        else if (!strcmp(argv[i], "-t") && i + 1 < argc) latch_ms = atoi(argv[++i]);
        else if (!strcmp(argv[i], "-w") && i + 1 < argc) wait_ms = atoi(argv[++i]);
    }
    struct line_state *s = line_map(0);
    if (!s) return 1;
    pid_t pid = s->child_pid;
    if (pid <= 0 || s->plc_state != PLC_RUNNING) { printf("no running runtime under the supervisor\n"); return 1; }
    const int mpin = s->cfg.pin_marker;
    if (marker && marker_open(mpin) == -1) {
        printf("marker GPIO %d: %s (-m needs the Pi build and rpi_gpio)\n", mpin, strerror(errno));
        return 1;
    }
    if (gate_ms > 0) {
        int64_t until = line_now_ns() + (int64_t)gate_ms * 1000000LL;
        while (!s->gate_out && line_now_ns() < until) usleep(100);
        if (!s->gate_out) { printf("the gate did not go out within %d ms: nothing killed\n", gate_ms); return 1; }
        int64_t out = line_now_ns(), held = out + (int64_t)dwell_ms * 1000000LL;
        while (s->gate_out && line_now_ns() < held) usleep(100);
        if (!s->gate_out) {
            printf("the gate closed again %.0f ms after linekill saw it open, before -G %d ms: nothing killed\n",
                   (line_now_ns() - out) / 1e6, dwell_ms);
            return 1;
        }
        out_ms = (line_now_ns() - out) / 1e6;
    }
    uint32_t sc = s->safe_count;
    int64_t tm = 0;
    if (marker) {
        tm = line_now_ns();
        if (marker_set(mpin, 1) == -1) { printf("marker GPIO %d: %s\n", mpin, strerror(errno)); return 1; }
    }
    int64_t t0 = line_now_ns();
    if (kill(pid, sig) == -1) { perror("kill"); return 1; }
    while (s->safe_count == sc && line_now_ns() - t0 < (int64_t)latch_ms * 1000000LL) usleep(100);
    if (s->safe_count == sc) { printf("runtime pid %d killed: outputs NOT forced safe within %d ms\n", pid, latch_ms); return 1; }
    int64_t safe_ns = s->safe_ns;
    int reason = s->safe_reason;
    static const char *by[] = { [SAFE_EXIT] = "supervisor, after waitpid", [SAFE_WATCHDOG] = "supervisor watchdog",
                                [SAFE_SHUTDOWN] = "supervisor shutdown", [SAFE_CRASHLOOP] = "supervisor, crash loop",
                                [SAFE_CLOSE] = "lineplant, /dev/plc close" };
    if (brief)
        printf("outputs latched safe %.3f ms after the runtime was terminated (motor %s, gate %s), by %s\n", (safe_ns - t0) / 1e6,
               s->motor_out ? "ON" : "off", s->gate_out ? "OPEN" : "closed",
               reason == SAFE_CLOSE ? "lineplant's /dev/plc close handler" : reason > 0 && reason < SAFE_CLOSE ? "the supervisor" : "?");
    else
        printf("runtime pid %d killed (signal %d): outputs safe %.3f ms later (motor %s, gate %s) by %s\n", pid, sig,
               (safe_ns - t0) / 1e6, s->motor_out ? "ON" : "off", s->gate_out ? "OPEN" : "closed",
               reason > 0 && reason <= SAFE_CLOSE ? by[reason] : "?");
    if (s->cfg.plant_pi && reason == SAFE_CLOSE) {
        while (s->pins_safe_ns < safe_ns && line_now_ns() - safe_ns < 100000000LL) usleep(100);
        if (s->pins_safe_ns >= safe_ns && brief)
            printf("pins written safe %.3f ms after the runtime was terminated%s\n", (s->pins_safe_ns - t0) / 1e6,
                   s->pins_safe_ok ? "" : " (rpi_gpio REFUSED a write)");
        else if (s->pins_safe_ns >= safe_ns)
            printf("pins written safe %.3f ms after the kill (rpi_gpio %s every write)\n", (s->pins_safe_ns - t0) / 1e6,
                   s->pins_safe_ok ? "accepted" : "REFUSED one or more of");
        else printf("pins NOT written by lineplant within 100 ms\n");
    }
    /* 100 ms from the latch, not from the signal: the supervisor's watchdog latches up to a
     * second after a hung runtime's last scan. */
    while (s->safe_applied_ns < safe_ns && line_now_ns() - safe_ns < 100000000LL) usleep(100);
    if (s->safe_applied_ns >= safe_ns && brief)
        printf("%s %.3f ms after the runtime was terminated, at the next 1 ms tick%s\n",
               s->cfg.plant_pi ? "plant tick ran with motor off" : "simulated belt stopped", (s->safe_applied_ns - t0) / 1e6,
               s->cfg.plant_bench ? " (the simulated belt stopped there)" : "");
    else if (s->safe_applied_ns >= safe_ns)
        printf("%s %.3f ms after the kill, by the plant's first 1 ms tick after the latch%s\n",
               s->cfg.plant_pi ? "plant tick ran with motor off and gate closed" : "simulated belt stopped (motor off applied)",
               (s->safe_applied_ns - t0) / 1e6, s->cfg.plant_bench ? " (the simulated belt stopped there)" : "");
    else printf("plant tick did NOT apply the safe state within 100 ms\n");
    if (out_ms >= 0 && !brief) printf("gate out %.0f ms (since linekill saw it) when the runtime was killed\n", out_ms);
    if (marker) {
        printf("marker GPIO %d raised %.3f ms before the kill (the write took that long to return)\n", mpin, (t0 - tm) / 1e6);
        marker_set(mpin, 0);
    }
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
