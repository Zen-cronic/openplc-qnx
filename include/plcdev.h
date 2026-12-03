/* The /dev/plc devctl interface between the OpenPLC runtime's conveyor plugin
 * and lineplant, the resource manager that owns the line's I/O.
 *
 *   DCMD_PLC_CLAIM    this connection becomes the output owner. When it closes,
 *                     for any reason (a crash, kill -9, a normal exit), lineplant
 *                     puts the outputs in their safe state: motor off, gate home.
 *   DCMD_PLC_INPUTS   lineplant -> plugin, at the start of each scan
 *   DCMD_PLC_OUTPUTS  plugin -> lineplant, at the end of each scan
 *   DCMD_PLC_REPORT   plugin -> lineplant, on init, start and stop (PLC state, program)
 * Only the owner may send OUTPUTS and REPORT. */
#ifndef OPENPLC_QNX_PLCDEV_H
#define OPENPLC_QNX_PLCDEV_H

#include <devctl.h>
#include <stdint.h>

struct plc_dev_inputs {
    int32_t  arrival, gate_beam, run_switch;
    uint32_t encoder;
    int32_t  stall_ms;          /* test hook: run the next scan away for this long */
};

struct plc_dev_outputs {
    int32_t  motor, gate;
    uint32_t scan_period_us, last_scan_us, overruns;
};

struct plc_dev_report {
    int32_t  state;             /* PLC_STOPPED, PLC_RUNNING, PLC_TRANSITIONING */
    int32_t  reset_stats;       /* 1 on start: clear the scan counters */
    char     program[48];
};

#define DCMD_PLC_CLAIM   __DION(_DCMD_MISC, 0x50)
#define DCMD_PLC_INPUTS  __DIOF(_DCMD_MISC, 0x51, struct plc_dev_inputs)
#define DCMD_PLC_OUTPUTS __DIOT(_DCMD_MISC, 0x52, struct plc_dev_outputs)
#define DCMD_PLC_REPORT  __DIOT(_DCMD_MISC, 0x53, struct plc_dev_report)

#endif
