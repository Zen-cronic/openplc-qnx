/* linesup: supervisor for the OpenPLC runtime (plc_main) on the conveyor line.
 *
 * Main thread (SCHED_FIFO 50): spawn plc_main at SCHED_FIFO runtime_priority
 * (config/line.conf, default 20) and block in waitpid(). When it
 * exits for any reason, force the outputs safe (motor off, gate closed) through
 * line_force_safe(), then restart it after restart_delay_ms.
 * Watchdog thread (SCHED_FIFO 50, 5 ms timer pulse): if the runtime is RUNNING
 * but its scan has not reported for watchdog_ms, ask the runtime itself (STATUS
 * on its control socket). A STOP or a program change in progress answers
 * STOPPED or TRANSITIONING and is left alone; RUNNING with no scans is a stalled
 * scan: kill it and force outputs safe.
 * After a restart the outputs stay held safe until an operator Start
 * (`echo start > /dev/plc`), or resume by themselves with
 * resume_after_restart = auto in config/line.conf.
 * Crash-loop guard: 6 starts in 10 s leaves the line safe and stops.
 * The runtime runs as its own user (runtime_user, default plc), not root. It keeps
 * two abilities a non-root process lacks: PRIORITY, limited to 1-99 (OpenPLC puts
 * its threads at 48, 98 and 99; without it only 1-63 are allowed) and MEM_LOCK
 * (OpenPLC's mlockall). Everything else is a plain user's: /dev/shmem/openplc_line
 * (0600, root) and other users' files are closed to it.
 *
 * Plain POSIX plus QNX timer pulses; the same source builds for x86_64 and aarch64le.
 * usage: linesup [-l <log file>] [-s <control socket>] -- <plc_main path> [args...]
 *        (run from the runtime's directory; socket default run/plc_runtime.socket) */
#include "line.h"
#include <signal.h>
#include <spawn.h>
#include <dirent.h>
#include <grp.h>
#include <libgen.h>
#include <pwd.h>
#include <sys/neutrino.h>
#include <sys/procmgr.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <sys/wait.h>

#define SUP_PRIO 50

static struct line_state *s;
static volatile pid_t child, tripped;
static volatile int quitting, first_start = 1, held_note;
static const char *ctl_sock = "run/plc_runtime.socket";

/* The runtime's own answer to STATUS: 1 = RUNNING, 0 = anything else, -1 = no answer. */
static int runtime_says_running(void)
{
    int fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (fd < 0) return -1;
    struct sockaddr_un a = { .sun_family = AF_UNIX };
    snprintf(a.sun_path, sizeof a.sun_path, "%s", ctl_sock);
    struct timeval tv = { 0, 200000 };
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
    char buf[64] = "";
    int r = -1;
    /* MSG_NOSIGNAL: a runtime that dies between connect and send must not take
     * the supervisor down with SIGPIPE */
    if (connect(fd, (struct sockaddr *)&a, sizeof a) == 0 && send(fd, "STATUS\n", 7, MSG_NOSIGNAL) == 7) {
        ssize_t n = read(fd, buf, sizeof buf - 1);
        if (n > 0) { buf[n] = 0; r = strstr(buf, "STATUS:RUNNING") != NULL; }
    }
    close(fd);
    return r;
}

static void state(int st, const char *last)
{
    s->sup_state = st;
    snprintf(s->sup_last, sizeof s->sup_last, "%s", last);
}

static void *watchdog(void *arg)
{
    (void)arg;
    int chid = ChannelCreate(_NTO_CHF_PRIVATE);
    int coid = ConnectAttach(0, 0, chid, _NTO_SIDE_CHANNEL, 0);
    struct sigevent ev;
    SIGEV_PULSE_INIT(&ev, coid, SUP_PRIO, 1, 0);
    timer_t tid;
    timer_create(CLOCK_MONOTONIC, &ev, &tid);
    struct itimerspec its = { .it_value = { 0, 5000000 }, .it_interval = { 0, 5000000 } };
    timer_settime(tid, 0, &its, NULL);
    struct _pulse p;
    for (;;) {
        if (MsgReceivePulse(chid, &p, sizeof p, NULL) == -1) continue;
        pid_t c = child;
        int64_t t = line_now_ns();
        if (c <= 0 || c == tripped || s->plc_pid != c) { if (c <= 0) s->start_req = 0; continue; }
        /* A program (re)start reports RUNNING and zeroes plc_scans before its
         * first scan, while plc_last_scan_ns still holds the previous program's
         * last scan: until that first scan the gap is the swap pause, not a
         * stalled scan. */
        int scanning = s->plc_state == PLC_RUNNING && s->plc_scans > 0 && s->plc_last_scan_ns > s->spawn_ns;

        /* stalled scan: no heartbeat, yet the runtime says it is RUNNING (or has
         * gone silent for 20 watchdog periods) */
        int64_t age = t - s->plc_last_scan_ns, wd = (int64_t)s->cfg.watchdog_ms * 1000000LL;
        if (scanning && age > wd && (age > 20 * wd || runtime_says_running() == 1)) {
            tripped = c;
            kill(c, SIGKILL);
            line_force_safe(s, SAFE_WATCHDOG);
            s->fault_ns = s->safe_ns;
            s->plc_state = PLC_FAULT;
            state(SUP_SAFE_STATE, "scan stalled: runtime stopped, outputs safe");
            line_event(s, "supervisor", "Scan stalled %.0f ms. Runtime stopped. Motor off, gate closed.", age / 1e6);
            continue;
        }

        /* lineplant made the outputs safe because the runtime closed /dev/plc while
         * still alive (its plugin was unloaded outside a program change): hold them
         * until Start, the same as after a restart. */
        if (s->safe_latch && s->safe_reason == SAFE_CLOSE && s->sup_state == SUP_OK) {
            held_note = 1;
            state(SUP_SAFE_STATE, "runtime closed its I/O link: outputs safe");
            line_event(s, "supervisor", "Outputs held safe until Start.");
            continue;
        }

        /* (re)started runtime is scanning: release the outputs, or wait for Start */
        if (scanning && s->sup_state != SUP_OK) {
            if (!s->running_ns || s->running_ns < s->spawn_ns) s->running_ns = s->plc_last_scan_ns;
            if (!s->safe_latch || first_start || s->cfg.resume_auto || s->start_req) {
                int was_held = s->safe_latch;
                s->safe_latch = 0;
                s->start_req = 0;
                held_note = 0;
                first_start = 0;
                state(SUP_OK, was_held ? "outputs released" : "runtime running");
                if (was_held) line_event(s, "supervisor", "Outputs released. Line running.");
            } else if (!held_note) {
                held_note = 1;
                state(SUP_SAFE_STATE, "runtime restarted; outputs held until Start");
                line_event(s, "supervisor", "Runtime restarted. Outputs held safe until Start.");
            }
        }
    }
    return NULL;
}

/* The runtime's user: set up once, before the first spawn. Returns 1 when the
 * runtime is to run as run_uid:run_gid, 0 when it stays root, -1 on an error. */
static uid_t run_uid;
static gid_t run_gid;
static int runtime_cred(const char *log)
{
    const char *user = s->cfg.runtime_user, *dv = getenv("QNX_IO_DEVCTL");
    if (!strcmp(user, "root")) { printf("linesup: runtime_user = root: the runtime runs as root\n"); return 0; }
    if (dv && !strcmp(dv, "0")) {
        printf("linesup: QNX_IO_DEVCTL=0 maps the line's block (mode 0600, root): the runtime runs as root\n");
        return 0;
    }
    struct passwd *pw = getpwnam(user);
    if (!pw) { fprintf(stderr, "linesup: runtime_user %s: no such user\n", user); return -1; }
    if (pw->pw_uid == 0) return 0;
    run_uid = pw->pw_uid;
    run_gid = pw->pw_gid;
    /* The runtime inherits the supervisor's supplementary groups: give it only its
     * own. Root's access does not depend on its groups, so linesup loses nothing. */
    if (setgroups(1, &run_gid) == -1) { perror("linesup: setgroups"); return -1; }
    /* Allowed to non-root, inherited across the spawn: PRIORITY for 1-99 only, and
     * MEM_LOCK. The child gets the default non-root set for every other ability. */
    int rc = procmgr_ability(0,
        PROCMGR_ADN_NONROOT | PROCMGR_AOP_ALLOW | PROCMGR_AOP_INHERIT_YES | PROCMGR_AID_PRIORITY,
        PROCMGR_ADN_NONROOT | PROCMGR_AOP_SUBRANGE | PROCMGR_AOP_INHERIT_YES | PROCMGR_AID_PRIORITY,
        (uint64_t)1, (uint64_t)99,
        PROCMGR_ADN_NONROOT | PROCMGR_AOP_ALLOW | PROCMGR_AOP_INHERIT_YES | PROCMGR_AID_MEM_LOCK,
        PROCMGR_AID_EOL);
    if (rc != EOK) { fprintf(stderr, "linesup: procmgr_ability: %s\n", strerror(rc)); return -1; }
    /* What the runtime writes: its log and its run folder (control socket, watchdog marker). */
    int fd = open(log, O_WRONLY | O_CREAT | O_APPEND, 0644);
    if (fd == -1 || fchown(fd, run_uid, run_gid) == -1) { fprintf(stderr, "linesup: %s: %s\n", log, strerror(errno)); return -1; }
    close(fd);
    char dir[256];
    snprintf(dir, sizeof dir, "%s", ctl_sock);
    const char *rd = dirname(dir);
    mkdir(rd, 0755);
    if (chown(rd, run_uid, run_gid) == -1) { fprintf(stderr, "linesup: %s: %s\n", rd, strerror(errno)); return -1; }
    DIR *d = opendir(rd);
    for (struct dirent *e; d && (e = readdir(d));) {
        if (e->d_name[0] == '.') continue;
        char p[512];
        snprintf(p, sizeof p, "%s/%s", rd, e->d_name);
        lchown(p, run_uid, run_gid);
    }
    if (d) closedir(d);
    printf("linesup: the runtime runs as %s (uid %d, gid %d) with PRIORITY 1-99 and MEM_LOCK\n",
           user, (int)run_uid, (int)run_gid);
    return 1;
}

static void on_term(int sig) { (void)sig; quitting = 1; if (child > 0) kill(child, SIGTERM); }

int main(int argc, char **argv)
{
    const char *log = "plc_main.log";
    int a = 1;
    for (; a < argc && strcmp(argv[a], "--"); a++)
        if (!strcmp(argv[a], "-l") && a + 1 < argc) log = argv[++a];
        else if (!strcmp(argv[a], "-s") && a + 1 < argc) ctl_sock = argv[++a];
    if (a + 1 >= argc) { fprintf(stderr, "usage: linesup [-l log] -- <plc_main> [args...]\n"); return 2; }
    char **cargv = &argv[a + 1];

    s = line_map(0);
    if (!s) return 1;
    int drop = runtime_cred(log);
    if (drop == -1) {
        line_force_safe(s, SAFE_EXIT);
        line_event(s, "supervisor", "Cannot set up the runtime's user %s. Line left safe.", s->cfg.runtime_user);
        return 1;
    }
    fflush(stdout);
    s->sup_pid = getpid();
    s->restarts = 0;
    struct sched_param sp = { .sched_priority = SUP_PRIO };
    pthread_setschedparam(pthread_self(), SCHED_FIFO, &sp);
    signal(SIGTERM, on_term);
    signal(SIGINT, on_term);

    pthread_attr_t pa;
    pthread_attr_init(&pa);
    pthread_attr_setinheritsched(&pa, PTHREAD_EXPLICIT_SCHED);
    pthread_attr_setschedpolicy(&pa, SCHED_FIFO);
    pthread_attr_setschedparam(&pa, &sp);
    pthread_t th;
    pthread_create(&th, &pa, watchdog, NULL);
    line_event(s, "supervisor", "Watching the runtime (watchdog %d ms, after a restart: %s)",
               s->cfg.watchdog_ms, s->cfg.resume_auto ? "resume" : "wait for Start");

    int64_t window[6] = { 0 };
    unsigned nstart = 0;
    while (!quitting) {
        int64_t t = line_now_ns();
        window[nstart % 6] = t;
        if (nstart >= 6 && t - window[(nstart + 1) % 6] < 10000000000LL) {
            line_force_safe(s, SAFE_CRASHLOOP);
            state(SUP_SAFE_STATE, "crash loop: line left safe");
            line_event(s, "supervisor", "Runtime keeps failing (6 starts in 10 s). Line left safe.");
            return 1;
        }
        nstart++;

        posix_spawn_file_actions_t fa;
        posix_spawn_file_actions_init(&fa);
        posix_spawn_file_actions_addopen(&fa, 1, log, O_WRONLY | O_CREAT | O_APPEND, 0644);
        posix_spawn_file_actions_adddup2(&fa, 1, 2);
        /* The runtime starts at a stated priority, not the supervisor's own.
         * OpenPLC then sets its scan task, dispatcher and watchdog threads to
         * their own SCHED_FIFO levels (plc_state_manager.cpp, task_policy.h). */
        posix_spawnattr_t sa;
        posix_spawnattr_init(&sa);
        struct sched_param rsp = { .sched_priority = s->cfg.runtime_priority };
        posix_spawnattr_setschedpolicy(&sa, SCHED_FIFO);
        posix_spawnattr_setschedparam(&sa, &rsp);
        posix_spawnattr_setflags(&sa, POSIX_SPAWN_SETSCHEDULER | POSIX_SPAWN_SETSCHEDPARAM);
        if (drop) {   /* real, effective and saved ids all become the runtime's, before it runs */
            uint32_t xf = 0;
            posix_spawnattr_getxflags(&sa, &xf);
            posix_spawnattr_setcred(&sa, run_uid, run_gid);
            posix_spawnattr_setxflags(&sa, xf | POSIX_SPAWN_SETCRED);
        }
        s->spawn_ns = line_now_ns();
        held_note = 0;   /* each restart announces its own hold, or the line stays RESTARTING */
        state(SUP_RESTARTING, nstart > 1 ? "restarting the runtime" : "starting the runtime");
        pid_t pid;
        int rc = posix_spawn(&pid, cargv[0], &fa, &sa, cargv, NULL);
        posix_spawn_file_actions_destroy(&fa);
        posix_spawnattr_destroy(&sa);
        if (nstart == 1 && !rc)
            printf("linesup: runtime spawned at SCHED_FIFO %d\n", s->cfg.runtime_priority), fflush(stdout);
        if (rc) {
            line_force_safe(s, SAFE_EXIT);
            line_event(s, "supervisor", "Cannot start %s: %s", cargv[0], strerror(rc));
            sleep(1);
            continue;
        }
        child = pid;
        s->child_pid = pid;
        if (nstart > 1) {
            s->restarts++;
            line_event(s, "supervisor", "Runtime restarted (restart %u).", s->restarts);
        }

        int st;
        while (waitpid(pid, &st, 0) == -1 && errno == EINTR) { }
        int64_t t_exit = line_now_ns();
        if (tripped != pid) {
            /* lineplant usually got there first: the runtime's /dev/plc connection
             * closed when it died. Keep that record; force safe only if it did not. */
            int by_close = s->safe_latch && s->safe_reason == SAFE_CLOSE && s->safe_ns >= s->spawn_ns;
            if (!by_close) {
                line_force_safe(s, quitting ? SAFE_SHUTDOWN : SAFE_EXIT);
                s->fault_ns = t_exit;
            }
            s->plc_state = PLC_FAULT;
            state(SUP_SAFE_STATE, "runtime stopped: outputs safe");
            if (WIFSIGNALED(st))
                line_event(s, "supervisor", "Runtime stopped (signal %d). Motor off, gate closed.", WTERMSIG(st));
            else
                line_event(s, "supervisor", "Runtime exited (status %d). Motor off, gate closed.", WEXITSTATUS(st));
        }
        child = 0;
        s->child_pid = 0;
        first_start = 0;   /* only the very first runtime starts without an operator Start */
        for (int i = 0; i < s->cfg.restart_delay_ms / 10 && !quitting; i++) usleep(10000);
    }
    line_force_safe(s, SAFE_SHUTDOWN);
    state(SUP_SAFE_STATE, "supervisor stopped");
    return 0;
}
