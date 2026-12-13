# How Latcho works, in detail

The longer material behind the [README](../README.md): who it is for, every QNX feature with its numbers, the demo beat by beat, the words used, the processes, the ladder programs, the layout and how it was built. Every number links to its row in [FACTS.md](../FACTS.md).

## Who it's for

A controls integrator who builds small sorting and packaging lines, and wants the open-source PLC runtime on a real-time OS without giving up the OpenPLC Editor. QNX already runs factory PLCs and SCADA systems ([QNX, industrial automation](https://qnx.software/en/industries/industrial-automation)); OpenPLC's runtime runs on Linux, and this port puts it on QNX. Also a college PLC lab that teaches ladder logic and wants students to see what the operating system does underneath it. In one such course, OpenPLC stations cost about $500 each, where industrial hardware and software "would have cost multiple thousands per station" ([ASEE 2023](https://peer.asee.org/44420)).

The line follows the usual machine rule against unexpected start-up (the idea behind ISO 14118): when the runtime ends, the outputs go off, the supervisor restarts the runtime, and **the belt stays stopped until a person presses Start**. OSHA's example of what that rule guards against: "A jammed conveyor system suddenly releases, crushing a worker who is trying to clear the jam" ([OSHA](https://www.osha.gov/control-hazardous-energy)). Here, in all 205 terminations the outputs were latched off within one 10 ms scan: a median 0.15 ms, against 0.68 ms when only the supervisor does it ([F3, F3a](../FACTS.md#the-line)). It is the software's half of the rule, not a safety function and not certified; on a real machine the emergency stop stays in hardware. What it adds is a predictable stop: a crash ends with the outputs off and the belt waiting, never with the machine running on its last outputs or starting again by itself.

Beyond cars, QNX says it is pursuing robotics, industrial automation and other systems "in which software must support safe and reliable interaction with the physical environment" ([QNX, 2026-10-20](https://qnx.software/en/press-release/2026/blackberry-qnx-royalty-backlog-exceeds-1-2-billion)). A PLC on a factory line is one of those. It has to keep its scan timing when the controller is busy, and stop predictably when its own software fails. Those are the two things this port measures: with every CPU busy, 0 of 60,347 scans started late ([F10](../FACTS.md#real-time)), and the outputs go off a median 0.15 ms after the runtime is terminated ([F3](../FACTS.md#the-line)). All of it is on a simulated line, and none of it is endorsed by QNX.

## QNX features used, in full

| QNX feature | What it does in this port | Where | Our number (simulated line, QEMU) |
|---|---|---|---|
| `io_close_ocb` in a resource manager | lineplant owns the outputs. When the runtime's connection to `/dev/plc` closes, for any reason including `kill -9`, lineplant latches them off itself: it sets the safe latch and clears the motor and gate values, and its 1 ms tick keeps them off. No other process has to notice first. On the Pi bench rig (`plant = bench`) the same handler writes the motor light off and the servo's closed pulse on the Pi's pins before it returns (not run on the Pi yet) | `plant/lineplant.c:427-455`, `plant/lineplant.c:415-422` | safe latch set a median 0.151 ms after the runtime was terminated, 0.096 to 4.091 ms; the simulated belt stopped at the next 1 ms tick, 0.163 to 5.514 ms after termination (median 0.945 ms). 205 terminations on QEMU (149 for the belt); with the laptop host quiet, 0.099 to 0.155 ms over 15 ([F3, F3b](../FACTS.md#the-line), [timing on QEMU](../FACTS.md#timing-on-qemu), [F22](../FACTS.md#qnx-features-used)) |
| `devctl()` | The OpenPLC runtime's I/O plugin sends two messages per scan: inputs in, outputs out. It never maps the line's shared memory. Only the connection that claimed the outputs may set them | `qnx/plugins/conveyor_plugin.c:159-215`, `plant/lineplant.c:458-493` | 2 messages per 10 ms scan; demo-sim checks the runtime has no mapping of the block ([F21](../FACTS.md#qnx-features-used)) |
| Resource manager (`resmgr_attach`, `iofunc_*`) | `/dev/plc` is also the line's I/O as text. `cat /dev/plc` prints beams, encoder, motor, gate, PLC state and the outputs' owner in plain words; `echo box > /dev/plc` places a box | `plant/lineplant.c:695-720` | answers while the line runs |
| Real-time priorities and priority inheritance | The supervisor starts the runtime at FIFO 20. OpenPLC runs the program at FIFO 48 and its dispatcher at 98, and the dispatcher sends the two I/O messages per scan. QNX runs the thread that receives a message at the sender's priority, so lineplant serves that I/O at 98 without being told to. The kernel trace shows it: 318 of 318 of the runtime's I/O messages served at 98 | `supervisor/linesup.c:237-251`, `plant/lineplant.c:734` | 10 min with every CPU busy: 0 late scans of 60,347 (late: started more than 1.5 times the period after the one before, as the operator screen counts it); scan period 9.66 to 10.38 ms. With no load: 0 late of 60,236, period 7.67 to 12.38 ms ([F10, F10a](../FACTS.md#real-time), [F28](../FACTS.md#qnx-features-used)) |
| Microkernel process isolation, `waitpid()` | The runtime, the plant, the supervisor and the operator screen are separate processes. The supervisor wakes from `waitpid()` as the second line: it latches the outputs off if lineplant hasn't, restarts the runtime and holds the belt until Start | `supervisor/linesup.c:268`, `include/line.h:229` | safe latch a median 0.681 ms after the runtime was terminated, with the close path switched off or no `/dev/plc` owner, 0.517 to 3.410 ms over 12 terminations on the current build ([F3a](../FACTS.md#the-line)) |
| Kernel event trace (`tracelogger`, instrumented kernel) | One termination as QNX's kernel recorded it: the runtime's threads die within 63 µs, the dying process sends lineplant the close for its `/dev/plc` connection, lineplant latches the outputs off and its next 1 ms tick stops the belt, all before the supervisor's `waitpid()` wakes | `qnx/trace/capture.sh`, `qnx/trace/timeline.py` | 2 runs: close received 165 to 175 µs after `SignalKill()`, supervisor awake at 2.0 to 2.3 ms; linekill's own latch stamps, 0.169 and 0.179 ms, fall where the trace puts the latch ([F28](../FACTS.md#qnx-features-used)) |
| `procmgr_ability()`, `posix_spawnattr_setcred()` | The runtime runs as its own user, `plc`, not root. The supervisor lets it keep two abilities a plain user lacks, priorities 1 to 99 (OpenPLC's threads sit at 48, 98 and 99) and memory locking, then starts it as `plc`. `/dev/plc` is read-write for root and the `plc` group only. The screen's server drops to its own user too | `include/runas.h:42-63`, `supervisor/linesup.c:143-177`, `supervisor/linesup.c:243-244`, `plant/lineplant.c:705-719`, `hmi-server/hmi_server.c:319-328` | `pidin` shows uid 1100 at 99f, 98f and 48f; another user's `cat /dev/plc` is refused; demo-sim and the termination set pass, 7 of 7 runs ([F25](../FACTS.md#qnx-features-used)) |
| `procmgr_ability()` limits, checked | `qnx/privilege-check.sh` starts a test process exactly the way the runtime is started and tries things. It gets FIFO 48, 98 and 99 and memory locking; it is refused FIFO 100, the line's shared block, registering a path, `setuid(0)`, I/O privileges and signalling the kernel | `qnx/tools/privcheck.c` | 13 of 13 as expected ([F26](../FACTS.md#qnx-features-used)) |
| Security policy (`secpol`), enforced | On a second QEMU image the line runs under a QNX security policy. Each process gets its own security type, and the runtime's type, `plc_main_t`, gets just what OpenPLC was seen to use. The policy came from `secpolgenerate` while the line ran, with four hand edits. Leave `QNX_SECPOL` unset and nothing changes | `qnx/secpol/line.policy`, `include/runas.h:70-79` | demo passes every beat under the policy; the runtime is refused FIFO 100, `setuid(0)` and I/O privileges ([F29](../FACTS.md#qnx-features-used)) |
| Timer pulses (`timer_create`, `MsgReceivePulse`) | The conveyor ticks every 1 ms at FIFO 60. The supervisor's watchdog checks the scan every 5 ms at FIFO 50 | `plant/lineplant.c:372-383`, `supervisor/linesup.c:73-83` | the watchdog stops a scan that has not reported for 50 ms |
| io-sock: OpenPLC's Modbus TCP server | OpenPLC's own Modbus server, its upstream Python plugin, runs inside the runtime on the SDP's Python 3.13 and serves the line's coils and beams over io-sock, QNX OS 8.0's network stack. Modbus isn't new; it now runs in the runtime on QNX | `qnx/modbus.sh`, `qnx/python/SOURCE.md` | upstream's Modbus pytest on QNX: 69 of 73; with every VM CPU busy and a client polling every 20 ms, 0 late scans in two 120 s runs ([F27](../FACTS.md#the-port)) |
| `qcc`/`q++`, qnx-ports layout | Upstream is fetched at a pinned commit and patched, then built for x86_64 and aarch64le with the qnx-ports `common.mk` layout | `qnx/common.mk`, `patches/` | 0 warnings; OpenPLC's host tests on QNX: 25 of 25, which are 9 core runtime tests, the HMI plugin's test and 15 cases of its bad-manifest test ([F12](../FACTS.md#the-port)) |

It also runs other people's programs: 10 OpenPLC projects published on GitHub, 7 ladder and 3 structured text, ran on QNX with every checked output right at every scan, and the check failed both copies with a fault put in ([F23](../FACTS.md#the-port), [docs/third-party-programs.md](third-party-programs.md)).

The upstream pull requests and issues are listed in the README, under [Upstream contributions](../README.md#upstream-contributions), with the details in [UPSTREAM.md](../UPSTREAM.md).

Not ported yet: OpenPLC's web server and its upload page. A program gets onto the target this way instead: make it in the OpenPLC Editor, compile it on the host for QNX (`qnx/build-program.sh`), and load it into the running runtime with `qnx/load-program.sh`, which stops the runtime, swaps the program and starts it again in the same process ([F5](../FACTS.md#the-line), [F16](../FACTS.md#the-port)). START and STOP go through `plcctl`. OpenPLC's Python plugins do run: its Modbus TCP server is on with `MODBUS=1` ([F27](../FACTS.md#the-port)). The full list of what's simulated or missing is under [What we'll tell you before you find it](../README.md#what-well-tell-you-before-you-find-it).

## The demo, beat by beat

1. The timer rung (`gate_time`): when a box breaks the arrival beam, wait 1.5 s, then open the gate. That works at full speed. When the belt slows under load, the timer doesn't know, the gate opens 74-75 mm early and the box goes past.
2. One command swaps in the encoder rung (`gate_position`): open the gate when the encoder says the belt has moved 300 mm. It loads into the same `plc_main` process. The outputs hold their last values for the 0.6 s the scan is paused, so the belt keeps moving. The next box is diverted within 2 mm of the gate.
3. Terminate the runtime with `kill -9`, so it gets no chance to clean up. QNX closes its connection to `/dev/plc`, and lineplant latches the outputs off, a median 0.15 ms later: motor off, gate closed. The simulated belt stops at the plant's next 1 ms tick. The supervisor sees the runtime end a moment later.
4. The supervisor restarts the runtime. The belt waits until Start is pressed, then sorts again.

`qnx/demo-sim.sh` runs all four and checks each one from outside, through the HMI backend. `qnx/close-path-set.sh` runs it five times, then ten terminations with every CPU busy, then once with the close path switched off and once with no `/dev/plc` owner; all seven runs end `ALL BEATS PASS`: [docs/evidence/close-path-2026-12-04.txt](evidence/close-path-2026-12-04.txt). The same set again with the laptop host quiet and with every host core busy, 7 of 7 each: [docs/evidence/close-path-set-host-quiet-2026-12-04.txt](evidence/close-path-set-host-quiet-2026-12-04.txt), [docs/evidence/close-path-set-host-busy-2026-12-04.txt](evidence/close-path-set-host-busy-2026-12-04.txt). The older [docs/evidence/demo-sim-5-runs.txt](evidence/demo-sim-5-runs.txt) is from before the close path existed, so its times from termination to the safe latch (0.57 to 0.96 ms) are the supervisor's path ([F3a](../FACTS.md#the-line)).

## Words used here

- **PLC** (programmable logic controller): the computer that runs a machine. It reads sensors, runs its program, sets outputs like motors and valves, and repeats.
- **Ladder logic**: the drawing language most PLC programs are written in. It looks like an electrical diagram: contacts on the left, outputs on the right.
- **Rung**: one line of a ladder program, one rule. "When the beam is blocked, wait 1.5 s, then open the gate" is one rung.
- **Scan**: one pass of the program: read inputs, run every rung, write outputs. Here it repeats every 10 ms.
- **OpenPLC**: an open-source PLC. The Editor draws the program on your computer; the runtime runs it on the controller.
- **QNX**: a real-time operating system. Its microkernel runs drivers and services as separate processes.

## What runs where

| Process | What it does |
|---|---|
| `plc_main` | The OpenPLC runtime core, unmodified apart from `patches/`, built with `qcc`/`q++`. Runs as the user `plc`. Loads the program module, scans it every 10 ms, takes STOP/START on its control socket. |
| `libconveyor_plugin.so` | OpenPLC native plugin: claims the outputs on `/dev/plc`, then each scan fetches the beams, run switch and encoder with one `devctl()` and sends the motor and gate back with another. |
| `lineplant` | The conveyor's I/O owner, and in simulation its physics. Serves `/dev/plc`. Switches the outputs off when the runtime's connection closes. Holds them at their last values during a program change. With `plant = bench` it keeps simulating the belt on the Pi and drives the motor light and the servo, and reads the beams, through `rpi_gpio`. |
| `linesup` | Supervisor: starts the runtime at a stated priority; if it ends or its scan stalls, makes sure motor and gate are off, restarts it and holds the outputs until Start. |
| `hmi-server` | Serves the operator screen in `hmi/` and the line state as JSON and Server-Sent Events ([hmi/CONTRACT.md](../hmi/CONTRACT.md)). |

## The ladder programs

| Program | Rung | I/O |
|---|---|---|
| `gate_time` | On the arrival edge, a 1.5 s `TON` timer (300 mm at 200 mm/s) opens the gate for 200 ms. | `%IX0.0` arrival beam, `%IX0.1` gate beam, `%IX0.2` run switch, `%ID0` encoder, `%QX0.0` motor, `%QX0.1` gate |
| `gate_position` | On each arrival edge, queue `encoder + 3000` (300 mm) for that box; open the gate when the encoder reaches the position of the box at the front of the queue. Boxes 45 mm apart are each diverted on their own gate opening ([F24](../FACTS.md#the-line)). | same |

The Editor projects are in `editor-projects/`; `programs/` holds what the Editor's compiler generated from them. `editor-projects/ldgen.py` takes the 1.5 s, the 3000 counts and the 200 ms from `config/line.conf`, so after `qnx/calibrate.sh` has measured the belt the rungs are regenerated from the real numbers.

This repo is a port, not a copy: it pins [OpenPLC Runtime v4](https://github.com/Autonomy-Logic/openplc-runtime) at `v4.4.0` (`4bae930`), fetches it at build time and applies five small patches. [UPSTREAM.md](../UPSTREAM.md) has the pins, the patches and their upstream PR and issues.

## Layout

```
scripts/       fetch-upstream.sh and the upstream pins, check-facts.sh
patches/       the patch series applied to openplc-runtime
qnx/           QNX build (Makefile, common.mk, nto-x86_64-o, nto-aarch64-le), the plugins, tools,
               env.sh, deploy, demo (sim and Pi), line-up, pi-check, calibrate, runtime-check,
               upstream-test and measurement scripts, tools/gpiotool.c, tools/fake_rpi_gpio.c (a stand-in
               for rpi_gpio, for rehearsing the bench path on the VM)
include/       line.h, the shared block (plant, supervisor, HMI server); plcdev.h, the /dev/plc devctl messages
plant/         lineplant (/dev/plc: the simulated conveyor; on the Pi bench rig, the Pi 5's pins in pi_io.c)
supervisor/    linesup, linekill
hmi-server/    the HMI backend
hmi/           the operator screen, and plant3d.html, a 3D view of the line driven by the same state: it shows a controller stop, the next step and the gate rung (?replay=stop-and-start plays a recording from the QNX VM)
config/        line.conf: every number of the line in one place
editor-projects/, programs/   the ladder programs, as drawn and as compiled
docs/          the screen capture and the evidence logs behind FACTS.md
```

## How this was built

I built this with Claude Code, an AI coding agent, doing most of the typing: the port's build files and patches, the plant, the supervisor, the scripts, and the measurements. Every claim had to survive a run on the QNX target, and the numbers in FACTS.md come from commands you can run again. The OpenPLC runtime itself is upstream's code; this repo only adds five small patches to it. The operator screen was designed and built the same way, from screenshots of the running line. QNX has written about porting open-source software to QNX with AI coding agents, where the agent proves each claim with command output and a person decides what ships ([QNX blog, 2026-10-29](https://qnx.software/en/blog/2026/porting-to-qnx-with-ai-coding-agents)). This port was built the same general way. The checks I wouldn't skip were OpenPLC's own tests ([F12](../FACTS.md#the-port), [F27](../FACTS.md#the-port)), ten programs other people wrote ([F23](../FACTS.md#the-port)) and a kernel trace of the stop ([F28](../FACTS.md#qnx-features-used)).
