// SPDX-License-Identifier: GPL-3.0-only
/* plcio_rm: QNX resource manager for the PLC's digital I/O.
 *   /dev/plc/in0   read "0\n"/"1\n"; write "0"/"1" to set the input (a button)
 *   /dev/plc/out0  read the coil; the PLC's QNX I/O plugin writes it each change
 * Every change is logged with a CLOCK_MONOTONIC timestamp. */
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/iofunc.h>
#include <sys/dispatch.h>

static resmgr_connect_funcs_t connect_funcs;
static resmgr_io_funcs_t io_funcs;
static iofunc_attr_t attr_in, attr_out;
static int val_in, val_out;

static int *value_of(iofunc_attr_t *a) { return a == &attr_in ? &val_in : &val_out; }
static const char *name_of(iofunc_attr_t *a) { return a == &attr_in ? "in0" : "out0"; }

static int io_read(resmgr_context_t *ctp, io_read_t *msg, RESMGR_OCB_T *ocb)
{
    int status = iofunc_read_verify(ctp, msg, ocb, NULL);
    if (status != EOK) return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) return ENOSYS;
    static char buf[2];
    buf[0] = *value_of(ocb->attr) ? '1' : '0';
    buf[1] = '\n';
    size_t off = (size_t)ocb->offset, n = 0;
    if (off < 2) {
        n = 2 - off;
        if (n > _IO_READ_GET_NBYTES(msg)) n = _IO_READ_GET_NBYTES(msg);
    }
    _IO_SET_READ_NBYTES(ctp, n);
    if (n == 0) return _RESMGR_NPARTS(0);
    SETIOV(ctp->iov, buf + off, n);
    ocb->offset += n;
    return _RESMGR_NPARTS(1);
}

static int io_write(resmgr_context_t *ctp, io_write_t *msg, RESMGR_OCB_T *ocb)
{
    int status = iofunc_write_verify(ctp, msg, ocb, NULL);
    if (status != EOK) return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) return ENOSYS;
    size_t nbytes = _IO_WRITE_GET_NBYTES(msg);
    char c = '0';
    if (nbytes > 0 && resmgr_msgget(ctp, &c, 1, sizeof(msg->i)) == -1) return errno;
    int v = (c == '1');
    int *cur = value_of(ocb->attr);
    if (v != *cur) {
        struct timespec ts;
        clock_gettime(CLOCK_MONOTONIC, &ts);
        printf("[plcio_rm] t=%.1fms /dev/plc/%s %d -> %d\n",
               ts.tv_sec * 1e3 + ts.tv_nsec / 1e6, name_of(ocb->attr), *cur, v);
        fflush(stdout);
        *cur = v;
    }
    _IO_SET_WRITE_NBYTES(ctp, nbytes);
    return _RESMGR_NPARTS(0);
}

int main(void)
{
    dispatch_t *dpp = dispatch_create();
    if (!dpp) { perror("dispatch_create"); return EXIT_FAILURE; }
    resmgr_attr_t rattr;
    memset(&rattr, 0, sizeof rattr);
    rattr.nparts_max = 1;
    rattr.msg_max_size = 2048;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect_funcs, _RESMGR_IO_NFUNCS, &io_funcs);
    io_funcs.read = io_read;
    io_funcs.write = io_write;
    iofunc_attr_init(&attr_in, S_IFCHR | 0666, NULL, NULL);
    iofunc_attr_init(&attr_out, S_IFCHR | 0666, NULL, NULL);
    if (resmgr_attach(dpp, &rattr, "/dev/plc/in0", _FTYPE_ANY, 0, &connect_funcs, &io_funcs, &attr_in) == -1 ||
        resmgr_attach(dpp, &rattr, "/dev/plc/out0", _FTYPE_ANY, 0, &connect_funcs, &io_funcs, &attr_out) == -1) {
        perror("resmgr_attach"); return EXIT_FAILURE;
    }
    dispatch_context_t *ctp = dispatch_context_alloc(dpp);
    if (!ctp) { perror("dispatch_context_alloc"); return EXIT_FAILURE; }
    printf("plcio_rm: /dev/plc/in0 and /dev/plc/out0 registered, pid %d\n", getpid());
    fflush(stdout);
    for (;;) {
        if ((ctp = dispatch_block(ctp)) == NULL) { perror("dispatch_block"); return EXIT_FAILURE; }
        dispatch_handler(ctp);
    }
}
