# Facts behind every number

Every number and claim in the README, the operator screen (`hmi/`) and the demo film, with where it comes from and how to get it again.

- **Sim** means the simulated conveyor (`plant/lineplant.c`) on a QNX 8.0 QEMU virtual machine (x86_64, 2 CPUs) on my laptop.
- **HW** means the Raspberry Pi 5 and the real belt. **Nothing here is HW yet.** Every Sim number gets measured again on the Pi, and this file will say which is which.
- Times are US Eastern. Measured 2026-12-02 unless the row says otherwise.
- QNX SDP 8.0.6 (GCC 12.2.0). Target: `QNX noname 8.0.0 2026/10/30-09:10:05EDT x86pc x86_64`.

## The line

| ID | Claim, as worded | Value | Source | Sim/HW |
|---|---|---|---|---|
| F1 | The timer rung opened the gate **74-75 mm early** and the box was missed | 74 mm in 4 of 6 runs, 75 mm in 2 | `qnx/demo-sim.sh`, beat 1; six runs in [docs/evidence/demo-sim-5-runs.txt](docs/evidence/demo-sim-5-runs.txt) plus the run before them. The miss comes from encoder counts only (`plant/lineplant.c:69-78`). Expected from the numbers in `config/line.conf`: the box reaches the 150 mm slowdown in 0.75 s at 200 mm/s, then the 1.5 s timer runs out after 0.75 s more at 100 mm/s, so the gate opens at 225 mm, 75 mm short of the gate at 300 mm. The 1 ms plant tick makes it 74 or 75 | Sim |
| F2 | The encoder rung opened the gate **within 2 mm** of the gate and the box was diverted | +0 to +2 mm, 12 boxes in 6 runs | same runs, beats 2 and 4 ("Gate on target (+2 mm)") | Sim |
| F2a | "within **20 mm**" on the operator screen | the divert window, not a measurement | `config/line.conf` `divert_window_mm = 20`: a box counts as diverted if the gate is out while its leading edge is between 300 and 320 mm (`plant/lineplant.c`, the judging loop). The README and film use F2, the measured offset | Sim |
| F3 | Kill the runtime and the outputs are **safe in under 1 ms** (motor off, gate home) | 0.569 to 0.955 ms, 6 kills, no load. 0.962 and 1.035 ms, 2 kills, every CPU busy | `supervisor/linekill` prints it (`supervisor/linekill.c:23-27`). It times from its own `kill()` to the moment the supervisor, woken by `waitpid()` (`supervisor/linesup.c:193`), writes the safe state (`include/line.h:175`). On the Pi, the pins change at lineplant's next 1 ms tick, so add up to 1 ms there | Sim |
| F4 | After a restart the belt **waits for a person to press Start** | always, unless `resume_after_restart = auto` | `config/line.conf`; `supervisor/linesup.c:93-109`; demo-sim beat 4 checks it | Sim |
| F5 | A program change happens **in the same process**, and **the belt keeps moving** | same pid in 6 of 6 runs; belt never off in 84 to 97 samples per run | `qnx/load-program.sh`; demo-sim beat 2 compares the `plc_main` pid before and after, and samples the belt from the HMI backend every 50 ms through the swap | Sim |
| F6 | During a program change the scan **pauses about 0.6 s** while the outputs hold their last values | 614 to 633 ms, 8 changes | lineplant measures it from the runtime's last and first scan around the swap and logs "Program changed. Scan paused N ms" (`plant/lineplant.c:94-113`). With `HOLD=0` the outputs drop to 0 for that time, which is OpenPLC's own STOP behaviour | Sim |
| F7 | A box that reaches the arrival beam during those 0.6 s is not seen by either program | by design of the swap | the old program is stopped and the new one has not started. Don't change programs with a box between the beam and the gate | Sim |

## Real-time

| ID | Claim, as worded | Value | Source | Sim/HW |
|---|---|---|---|---|
| F8 | The ladder program scans **every 10 ms** | 10 ms | the Editor project's task (`editor-projects/gate_time/gate_time/project.json`: `"interval": "T#10ms"`, `"priority": 1`); `plc_main.log`: "GCD master-tick dispatcher running (base tick 10000000 ns)" | Sim |
| F9 | OpenPLC's scan task runs at **SCHED_FIFO 48**, its dispatcher at **98**, its watchdog at **99**; the supervisor starts the runtime at **SCHED_FIFO 20** | as stated | `pidin -p plc_main` on the target (20f, 99f, 98f, 48f); OpenPLC sets 48/98/99 itself (upstream `core/src/plc_app/task_policy.h`, `plc_state_manager.cpp`); linesup spawns at `runtime_priority` (`supervisor/linesup.c:164-176`, `config/line.conf`) | Sim |
| F10 | With every CPU busy for 10 minutes, **0 of 60,328 scans were late**; the scan period stayed between **9.68 and 10.31 ms** | late = OpenPLC's own `overruns` (a scan that ended after its next start was due). Start latency against the schedule 0.74 to 1.105 ms (average 0.798). Longest scan 0.055 ms | `qnx/scan-under-load.sh` (2026-12-02 23:26-23:46): `cpuload` on both CPUs at SCHED_RR 9 (`top`: 98.8% user), then the runtime's own `STATS`. Full output: [docs/evidence/scan-under-load.txt](docs/evidence/scan-under-load.txt) | Sim (QEMU), to be run again on the Pi |
| F10a | The same 10 minutes **with no load** (the control) | 9 late scans of 60,204; period 1.03 to 50.6 ms; start latency up to 41.1 ms | same file, second run. The loaded run was steadier than the idle one. My reading, not tested: an idle virtual CPU gets descheduled by the host and woken late, while a busy one keeps running. Another agent's test was running on a second QEMU VM on the same laptop at the start of this run. This is why every timing here gets measured again on the Pi | Sim (QEMU) |
| F11 | **Limit:** with every CPU busy at priority 9, a program change or a restart waits until the load stops | seen twice, 2026-12-02 | OpenPLC starts its state-change thread at the lowest SCHED_OTHER priority (`patches/openplc-runtime/0001`, which is what PR 288 proposes upstream). On QNX that is priority 1, below the load, so the thread never runs: `pidin` showed it `1o READY` while STOP waited, and the supervisor's watchdog then stopped the runtime after 1 s ([docs/evidence/scan-under-load.txt](docs/evidence/scan-under-load.txt), end). The scan itself and the kill-to-safe path (F3) are not affected | Sim |

## The port

| ID | Claim, as worded | Value | Source | Sim/HW |
|---|---|---|---|---|
| F12 | OpenPLC's own tests on QNX: **25 of 25 pass** | 9 core host tests (`tests/host/run.sh`'s list), the HMI plugin test and its 15 manifest variants | `qnx/upstream-tests.sh run`, 2026-12-02; summary in [docs/evidence/upstream-tests.txt](docs/evidence/upstream-tests.txt). Built as upstream's scripts build them, with q++, `-D_QNX_SOURCE` and `-lsocket`. Without patch 0004 or 0005: 9 of 25. **Not run:** the Unity/CMock tests in `tests/*.c` (need Ceedling, not in upstream's tree or on this machine), the host build-script checks, the sanitizer variant and the Python suites | QEMU target |
| F13 | The runtime is OpenPLC Runtime **v4.4.0**, unmodified apart from **5 patches** | `4bae930` | `scripts/upstream.env`; `patches/openplc-runtime/0001-0005`; [UPSTREAM.md](UPSTREAM.md). 0004 and 0005 are not sent upstream yet | - |
| F14 | Sent upstream: **1 pull request, 2 issues** to OpenPLC, **1 build recipe** to qnx-ports | all open, 0 comments (checked 2026-12-02 23:45) | https://github.com/Autonomy-Logic/openplc-runtime/pull/288, issues 286 and 287, https://github.com/qnx-ports/build-files/pull/357 (`gh api`) | - |
| F15 | It builds for **x86_64 and aarch64le** | both build with 0 warnings | `make -C qnx`. **The aarch64le build has not run on a Pi yet** | - |
| F16 | The rungs were **drawn as ladder in the OpenPLC Editor format and compiled by the Editor** | Editor v4.4.0 `--cli compile` | `qnx/build-program.sh`. The project files were written by `editor-projects/ldgen.py`, not drawn by hand in the Editor's window yet | - |

## QNX features used

| ID | Claim | Where |
|---|---|---|
| F17 | `/dev/plc` is a QNX resource manager: `cat /dev/plc` prints the line's I/O in plain words, `echo box > /dev/plc` places a box | `plant/lineplant.c:355-365` (`dispatch_create`, `iofunc_attr_init`, `resmgr_attach`), read and write handlers above it |
| F18 | The plant ticks on a 1 ms QNX timer pulse at SCHED_FIFO 60 | `plant/lineplant.c:210-221` (`ChannelCreate`, `SIGEV_PULSE_INIT`, `timer_create`, `MsgReceivePulse`) |
| F19 | The supervisor's watchdog runs on a 5 ms timer pulse at SCHED_FIFO 50 | `supervisor/linesup.c:62-72` |
| F20 | The runtime, the plant, the supervisor and the HMI server are separate processes. When the runtime dies, the others keep running | demo-sim beat 3: `kill -9` of `plc_main`; `pidin` |

## What "safe" means here

The supervisor sets a software latch in the line's shared memory block (`include/line.h:175`, `line_force_safe`). While the latch is set, lineplant drives the motor output to off and the gate to home on every 1 ms tick (`plant/lineplant.c:118-120`). That is all it is. It is not a safety function: it is not certified, nothing checks it independently, and any process that can open the shared block (mode 0666) could clear it. On a real machine, an emergency stop and guarding stay in hardware.

## Never claimed

- That this is safety-rated or certified, or a safety PLC.
- Any speed comparison between QNX and another operating system. Every number here is this project's own, on this setup.
- That the scan is driven by a QNX timer pulse. OpenPLC's own dispatcher times the scan with `clock_nanosleep`. Timer pulses drive the plant and the supervisor (F18, F19).
- That anything has run on the Pi or a real belt.
