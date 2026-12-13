/* Start a process as the runtime's own user, with only the abilities the runtime needs.
 * Shared by linesup (which starts plc_main this way) and privcheck (which starts itself
 * this way to show what such a process can and can't do). Plain QNX, x86_64 and aarch64le.
 *
 *   runas_lookup(user, &uid, &gid)   1: a non-root user, 0: root (stay root), -1: no such user
 *   runas_prepare(gid)               in the (root) parent, before spawning: the child gets only
 *                                    its own group, and the non-root abilities PRIORITY (1-99)
 *                                    and MEM_LOCK, inherited across the spawn. 0 or an errno
 *   runas_spawnattr(&sa, uid, gid)   set the child's real, effective and saved ids
 *
 * Why those two abilities: without PRIORITY a non-root thread may use priorities 1 to 63 only,
 * and OpenPLC puts its threads at 48, 98 and 99; OpenPLC calls mlockall(), which needs MEM_LOCK.
 * Every other ability is left at the default for a non-root process. */
#ifndef OPENPLC_QNX_RUNAS_H
#define OPENPLC_QNX_RUNAS_H

#include <dlfcn.h>
#include <errno.h>
#include <grp.h>
#include <pwd.h>
#include <spawn.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/procmgr.h>
#include <unistd.h>

#define RUNAS_PRIO_MAX 99

static inline int runas_lookup(const char *user, uid_t *uid, gid_t *gid)
{
    if (!strcmp(user, "root")) return 0;
    struct passwd *pw = getpwnam(user);
    if (!pw) return -1;
    if (pw->pw_uid == 0) return 0;
    *uid = pw->pw_uid;
    *gid = pw->pw_gid;
    return 1;
}

static inline int runas_prepare(gid_t gid)
{
    /* The child inherits our supplementary groups: give it only its own. Root's own
     * access does not depend on its groups, so the parent loses nothing. */
    if (setgroups(1, &gid) == -1) return errno;
    return procmgr_ability(0,
        /* ALLOW and SUBRANGE in one entry: given as two entries, the range was not applied
         * on QNX 8.0 and the user could take 100 and above (qnx/tools/privcheck.c checks it) */
        PROCMGR_ADN_NONROOT | PROCMGR_AOP_ALLOW | PROCMGR_AOP_SUBRANGE | PROCMGR_AOP_INHERIT_YES | PROCMGR_AID_PRIORITY,
        (uint64_t)1, (uint64_t)RUNAS_PRIO_MAX,
        PROCMGR_ADN_NONROOT | PROCMGR_AOP_ALLOW | PROCMGR_AOP_INHERIT_YES | PROCMGR_AID_MEM_LOCK,
        PROCMGR_AID_EOL);
}

static inline void runas_settype(posix_spawnattr_t *sa);

static inline void runas_spawnattr(posix_spawnattr_t *sa, uid_t uid, gid_t gid)
{
    uint32_t xf = 0;
    posix_spawnattr_getxflags(sa, &xf);
    posix_spawnattr_setcred(sa, uid, gid);
    posix_spawnattr_setxflags(sa, xf | POSIX_SPAWN_SETCRED);
    runas_settype(sa);
}

/* On an image with a QNX security policy (secpol): QNX_RUNTIME_TYPE=plc_main_t makes the child
 * start as that security type, so the policy, not the parent, decides its abilities. libsecpol
 * is loaded only then, so images without it are untouched. Unset (the default): nothing. */
static inline void runas_settype(posix_spawnattr_t *sa)
{
    const char *ty = getenv("QNX_RUNTIME_TYPE");
    if (!ty || !*ty) return;
    void *h = dlopen("libsecpol.so.1", RTLD_NOW);
    int (*set)(void *, posix_spawnattr_t *, const char *, unsigned) =
        h ? (int (*)(void *, posix_spawnattr_t *, const char *, unsigned))dlsym(h, "secpol_posix_spawnattr_settypeid") : NULL;
    int rc = set ? set(NULL, sa, ty, 1 /* SECPOL_TYPE_NAME */) : -1;
    fprintf(stderr, "runas: security type %s for the child: %s\n", ty,
            rc == 0 ? "set" : set ? strerror(errno) : "libsecpol.so.1 not found");
}

#endif
