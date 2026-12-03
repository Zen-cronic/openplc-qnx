# OpenPLC Runtime v4 on QNX 8.0, running a conveyor

Same belt, same slowdown: the timer rung opened the sorting gate 75 mm early and missed the box; the encoder rung opened it within 2 mm and diverted it. Both rungs were drawn as ladder in the OpenPLC Editor and run by the OpenPLC runtime on QNX 8.0 (simulated conveyor, QEMU; `qnx/demo-sim.sh` reproduces it).

This repo is a port, not a copy: it pins [OpenPLC Runtime v4](https://github.com/Autonomy-Logic/openplc-runtime) at `v4.4.0` (`4bae930`), fetches it at build time and applies three small patches. See [UPSTREAM.md](UPSTREAM.md) for the pins, the patches and their upstream PR and issues.

## What runs where

| Process | What it does |
|---|---|
| `plc_main` | The unmodified OpenPLC runtime core (plus `patches/`), built with `qcc`/`q++`. Loads the program module, scans it every 10 ms, takes STOP/START on its control socket. |
| `libconveyor_plugin.so` | OpenPLC native plugin: each scan copies the break-beams, run switch and encoder into the PLC image and the motor and gate coils back out. |
| `lineplant` | The conveyor's I/O owner. In simulation it is also the belt physics (1 ms timer pulse). Serves `/dev/plc`, a QNX resource manager: `cat /dev/plc` shows the I/O in plain words, `echo box > /dev/plc` places a box. On the Pi it becomes the GPIO layer. |
| `linesup` | Supervisor: if `plc_main` dies or its scan stalls, it forces motor off and gate home, restarts the runtime and holds the outputs until Start. |
| `hmi-server` | Serves the operator screen in `hmi/` and the line state as JSON and Server-Sent Events ([hmi/CONTRACT.md](hmi/CONTRACT.md)). |

## The ladder programs

| Program | Rung | I/O |
|---|---|---|
| `gate_time` | On the arrival edge, start tracking; a 1.5 s `TON` (300 mm at 200 mm/s) opens the gate for 200 ms. | `%IX0.0` arrival beam, `%IX0.1` gate beam, `%IX0.2` run switch, `%ID0` encoder, `%QX0.0` motor, `%QX0.1` gate |
| `gate_position` | On the arrival edge, latch `encoder + 3000` (300 mm); open the gate when the encoder reaches it. | same |

The Editor projects are in `editor-projects/`; `programs/` holds what the Editor CLI generated from them.

## Build and run (Linux host with QNX SDP 8.0)

```bash
source ~/qnx800/qnxsdp-env.sh
scripts/fetch-upstream.sh            # clone the pinned upstream into build/src and apply patches/
make -C qnx                          # x86_64 and aarch64le; nothing is written into the SDP
qnx/build-program.sh gate_position   # Editor CLI: LD -> ST -> C++, then q++ -> libplc_gate_position.so
qnx/demo-sim.sh 192.168.122.118      # deploy to the QEMU target and run the four beats
```

`qnx/run-trial.sh` reruns the port trial: the program loads, then STOP, START, and a program swap in the same process.
`qnx/load-program.sh <program>` changes the running program in one command (STOP, swap, START, same process).

## Layout

```
scripts/       fetch-upstream.sh and the upstream pins
patches/       the patch series applied to openplc-runtime
qnx/           QNX build (Makefile, common.mk, nto-x86_64-o, nto-aarch64-le), the plugins, tools, deploy and demo scripts
include/       line.h, shared by the plant, the plugin, the supervisor and the HMI server
plant/         lineplant (simulated conveyor, /dev/plc)
supervisor/    linesup, linekill
hmi-server/    the HMI backend
hmi/           the operator screen
config/        line.conf: every number of the line in one place
editor-projects/, programs/   the ladder programs, as drawn and as compiled
```

## What we'll tell you before you find it

- The conveyor is simulated today. The Raspberry Pi 5 and the belt are being built; the line numbers in `config/line.conf` are placeholders until they are measured.
- The ladder projects were written with `editor-projects/ldgen.py` in the Editor's file format and compiled by the Editor's own CLI. They have not yet been redrawn in the Editor GUI.
- The OpenPLC web server and its Python plugins do not run on QNX; programs are compiled on the host and copied over, and START/STOP go through `plcctl`.
- The runtime logs `Log socket connection failed` once a second, because the web server's log listener is not there. It is harmless.
- Each project declares a placeholder Modbus device so the Editor accepts the located I/O; it is never started.
- OpenPLC's own tests have not been run on QNX yet (`qnx/upstream-tests.sh` says pending).
- Timings shown by the HMI and the tools are our own measurements on our own setup.

## Licence

GPL-3.0-only, the same as OpenPLC Runtime. The STruC++ runtime headers used by the program modules carry their runtime exception.
