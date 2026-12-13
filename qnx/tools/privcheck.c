/* privcheck: what a process started the way linesup starts the runtime can and can't do.
 *
 *   privcheck [-u user]     run as root: sets up user (default plc) with include/runas.h, the
 *                           same calls linesup makes for plc_main, spawns itself as that user,
 *                           and prints one PASS or FAIL line per check, then a summary
 *
 * The child checks, each against what the runtime should get:
 *   allowed   SCHED_FIFO 48, 98 and 99 (OpenPLC's scan task, dispatcher, watchdog);
 *             mlockall(); opening /dev/plc (its group)
 *   refused   SCHED_FIFO 100 (above the 1-99 subrange); the line's shared block
 *             /dev/shmem/openplc_line; registering a path (resmgr_attach, PATHSPACE);
 *             setuid(0); granting itself another ability (IO) and taking I/O privileges
 *             (ThreadCtl); signalling procnto (pid 1,
 *             asked with the null signal, so nothing is sent);
 *             writing /etc/passwd
 *
 *   privcheck --open <path> allowed|refused
 *                           one check, as whatever user and security type it was started
 *                           with: open <path> read-write. Under the security policy
 *                           qnx/privilege-check.sh starts it as root with on -T <type>, so
 *                           file modes let it through and only the policy can refuse it:
 *                           "refused" passes on EPERM only (ENOENT, the line not running,
 *                           and EACCES, a file mode, fail)
 * Exit status 0 when every check comes out as expected. */
#include "runas.h"
#include <fcntl.h>
#include <pthread.h>
#include <sched.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/dispatch.h>
#include <sys/iofunc.h>
#include <sys/mman.h>
#include <sys/neutrino.h>
#include <sys/wait.h>

static int bad;

static void expect(const char *what, int ok_expected, int rc_errno)
{
    int ok = rc_errno == 0;
    int pass = ok == ok_expected;
    if (!pass) bad++;
    printf("  %s  %-48s %s%s%s\n", pass ? "PASS" : "FAIL", what,
           ok ? "allowed" : "refused: ", ok ? "" : strerror(rc_errno),
           ok_expected ? "" : (ok ? "  (should be refused)" : ""));
}

static int fifo(int prio)
{
    struct sched_param sp = { .sched_priority = prio };
    return pthread_setschedparam(pthread_self(), SCHED_FIFO, &sp);
}

static int try_open(const char *path, int flags)
{
    int fd = open(path, flags);
    if (fd == -1) return errno;
    close(fd);
    return 0;
}

static int open_check(const char *path, int want_ok)
{
    char what[96];
    snprintf(what, sizeof what, "open %s read-write (uid %d)", path, (int)geteuid());
    int e = try_open(path, O_RDWR);
    int pass = want_ok ? e == 0 : e == EPERM;
    printf("  %s  %-48s %s%s%s\n", pass ? "PASS" : "FAIL", what, e ? "refused: " : "allowed",
           e ? strerror(e) : "", pass ? "" : want_ok ? "  (should be allowed)"
           : e ? "  (should be refused by the policy: EPERM)" : "  (should be refused by the policy)");
    return pass ? 0 : 1;
}

static int child(void)
{
    printf("as uid %d euid %d gid %d (pid %d)\n", (int)getuid(), (int)geteuid(), (int)getgid(), getpid());
    expect("SCHED_FIFO 48 (scan task)", 1, fifo(48));
    expect("SCHED_FIFO 98 (dispatcher)", 1, fifo(98));
    expect("SCHED_FIFO 99 (watchdog)", 1, fifo(99));
    expect("SCHED_FIFO 100 (above the subrange)", 0, fifo(100));
    fifo(10);
    expect("mlockall(MCL_CURRENT | MCL_FUTURE)", 1, mlockall(MCL_CURRENT | MCL_FUTURE) ? errno : 0);
    munlockall();
    expect("open /dev/plc read-write (its group)", 1, try_open("/dev/plc", O_RDWR));
    expect("open /dev/shmem/openplc_line (the line's block)", 0, try_open("/dev/shmem/openplc_line", O_RDWR));
    expect("open /etc/passwd for writing", 0, try_open("/etc/passwd", O_WRONLY | O_APPEND));

    dispatch_t *dpp = dispatch_create();
    resmgr_connect_funcs_t cf;
    resmgr_io_funcs_t iof;
    iofunc_attr_t attr;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &cf, _RESMGR_IO_NFUNCS, &iof);
    iofunc_attr_init(&attr, S_IFNAM | 0666, NULL, NULL);
    int id = dpp ? resmgr_attach(dpp, NULL, "/dev/privcheck", _FTYPE_ANY, 0, &cf, &iof, &attr) : -1;
    expect("resmgr_attach /dev/privcheck (register a path)", 0, id == -1 ? errno : 0);
    if (id != -1) resmgr_detach(dpp, id, 0);

    expect("setuid(0)", 0, setuid(0) ? errno : 0);
    int rc = procmgr_ability(0, PROCMGR_ADN_NONROOT | PROCMGR_AOP_ALLOW | PROCMGR_AID_IO, PROCMGR_AID_EOL);
    if (getenv("QNX_RUNTIME_TYPE") && *getenv("QNX_RUNTIME_TYPE"))
        /* under a security policy the call returns 0 and changes nothing: the policy decides,
         * so the next line, which uses the ability, is the check that counts */
        printf("  info  %-48s %s\n", "procmgr_ability: allow itself IO", rc ? strerror(rc) : "returned 0 (the policy decides)");
    else
        expect("procmgr_ability: allow itself IO", 0, rc);
    expect("ThreadCtl: take I/O privileges", 0, ThreadCtl(_NTO_TCTL_IO_LEVEL, (void *)_NTO_IO_LEVEL_1) == -1 ? errno : 0);
    expect("kill(1, 0): may it signal procnto?", 0, kill(1, 0) ? errno : 0);
    return bad ? 1 : 0;
}

int main(int argc, char **argv)
{
    if (argc > 1 && !strcmp(argv[1], "--child")) return child();
    if (argc == 4 && !strcmp(argv[1], "--open")) return open_check(argv[2], !strcmp(argv[3], "allowed"));
    const char *user = "plc";
    for (int i = 1; i + 1 < argc; i++) if (!strcmp(argv[i], "-u")) user = argv[i + 1];
    if (geteuid() != 0) { fprintf(stderr, "privcheck: run it as root; it starts itself as %s\n", user); return 2; }
    uid_t uid;
    gid_t gid;
    int r = runas_lookup(user, &uid, &gid);
    if (r == -1) { fprintf(stderr, "privcheck: no user %s\n", user); return 2; }
    if (r == 0) { printf("privcheck: %s is root: nothing is dropped, checks skipped\n", user); return 0; }
    int rc = runas_prepare(gid);
    if (rc != EOK) { fprintf(stderr, "privcheck: abilities: %s\n", strerror(rc)); return 2; }
    posix_spawnattr_t sa;
    posix_spawnattr_init(&sa);
    runas_spawnattr(&sa, uid, gid);
    char *cargv[] = { argv[0], "--child", NULL };
    pid_t pid;
    printf("privcheck: started like the runtime (include/runas.h): user %s, PRIORITY 1-%d and MEM_LOCK\n",
           user, RUNAS_PRIO_MAX);
    fflush(stdout);
    rc = posix_spawn(&pid, argv[0], NULL, &sa, cargv, NULL);
    if (rc) { fprintf(stderr, "privcheck: spawn: %s\n", strerror(rc)); return 2; }
    int st;
    waitpid(pid, &st, 0);
    int ok = WIFEXITED(st) && WEXITSTATUS(st) == 0;
    printf("privcheck: %s\n", ok ? "every check as expected" : "SOME CHECKS FAILED");
    return ok ? 0 : 1;
}
