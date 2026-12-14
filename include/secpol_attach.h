/* Attach a resource manager path through the QNX security policy, when there is one.
 *
 *   secpol_attach(dpp, rattr, path, connect_funcs, io_funcs, attr)
 *       QNX_SECPOL=1 and libsecpol.so.1 present: secpol_resmgr_attach(), so a mount_point
 *       rule in the policy (qnx/secpol/line.policy) sets the path's owner, group and mode
 *       instead of this code. Returns the link id. If that call fails, it says why and
 *       exits 1, as a failed resmgr_attach() does in lineplant.
 *       Otherwise (the default): returns -1 without attaching, and the caller makes its
 *       usual resmgr_attach() call, unchanged.
 *   Either way it prints one line to stderr saying which path was taken.
 *
 * libsecpol is loaded with dlopen() only under QNX_SECPOL=1, so images without it are
 * untouched (the same pattern as include/runas.h). The signature is the one declared in
 * the SDP's <secpol/secpol.h> (QNX SDP 8.0), with secpol_file_t * as void *: handle NULL
 * means the default policy file, /proc/boot/secpol.bin. With no policy file the call
 * behaves as resmgr_attach(). Include after <sys/iofunc.h> and <sys/dispatch.h>. */
#ifndef OPENPLC_QNX_SECPOL_ATTACH_H
#define OPENPLC_QNX_SECPOL_ATTACH_H

#include <dlfcn.h>
#include <errno.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef int (*secpol_resmgr_attach_fn)(void *handle, dispatch_t *dpp, resmgr_attr_t *attr,
                                       const char *path, enum _file_type file_type, unsigned flags,
                                       const resmgr_connect_funcs_t *connect_funcs,
                                       const resmgr_io_funcs_t *io_funcs,
                                       iofunc_attr_t *iofunc_attr, bool *perms_set);

static inline int secpol_attach(dispatch_t *dpp, resmgr_attr_t *rattr, const char *path,
                                const resmgr_connect_funcs_t *cf, const resmgr_io_funcs_t *iof,
                                iofunc_attr_t *attr)
{
    const char *on = getenv("QNX_SECPOL");
    if (!on || strcmp(on, "1")) {
        fprintf(stderr, "lineplant: attaching %s with resmgr_attach (QNX_SECPOL not set)\n", path);
        return -1;
    }
    void *h = dlopen("libsecpol.so.1", RTLD_NOW);
    secpol_resmgr_attach_fn fn = h ? (secpol_resmgr_attach_fn)dlsym(h, "secpol_resmgr_attach") : NULL;
    if (!fn) {
        fprintf(stderr, "lineplant: QNX_SECPOL=1 but %s: attaching %s with resmgr_attach\n",
                h ? "secpol_resmgr_attach not in libsecpol.so.1" : "libsecpol.so.1 not found", path);
        return -1;
    }
    unsigned uid0 = attr->uid, gid0 = attr->gid, mode0 = attr->mode & 07777;
    bool set = false;
    int id = fn(NULL, dpp, rattr, path, _FTYPE_ANY, 0, cf, iof, attr, &set);
    if (id == -1) {
        fprintf(stderr, "lineplant: secpol_resmgr_attach %s: %s\n", path, strerror(errno));
        exit(1);
    }
    if (set)
        fprintf(stderr, "lineplant: %s attached with secpol_resmgr_attach: owner %u, group %u, mode %04o "
                "from the security policy (the code would have set %u, %u, %04o)\n",
                path, (unsigned)attr->uid, (unsigned)attr->gid, (unsigned)(attr->mode & 07777),
                uid0, gid0, mode0);
    else
        fprintf(stderr, "lineplant: %s attached with secpol_resmgr_attach: no mount_point rule for it, "
                "owner %u, group %u, mode %04o as the code set them\n", path, uid0, gid0, mode0);
    return id;
}

#endif
