# Facts behind every number

Every number and claim in the README, the operator screen (`hmi/`) and the demo film, with where it comes from and how to get it again.

- **Sim** means the simulated conveyor (`plant/lineplant.c`) on a QNX 8.0 QEMU virtual machine (x86_64, 2 CPUs) on my laptop.
- **HW** means the Raspberry Pi 5 and the real belt. **Nothing here is HW yet.** Every Sim number gets measured again on the Pi, and this file will say which is which.
- Times are US Eastern. Measured 2026-12-02 unless the row says otherwise.
- QNX SDP 8.0.6 (GCC 12.2.0). Target: `QNX noname 8.0.0 2026/10/30-09:10:05EDT x86pc x86_64`.

## The line

| ID | Claim, as worded | Value | Source | Sim/HW |
|---|---|---|---|---|
| F1 | The timer rung opened the gate **74-75 mm early** and the box was missed | 74 mm in 4 of 5 runs, 75 mm in 1 | `qnx/demo-sim.sh`, beat 1; five runs in [docs/evidence/demo-sim-5-runs.txt](docs/evidence/demo-sim-5-runs.txt). The miss comes from encoder counts only (`plant/lineplant.c:94-103`). Expected from the numbers in `config/line.conf`: the box reaches the 150 mm slowdown in 0.75 s at 200 mm/s, then the 1.5 s timer runs out after 0.75 s more at 100 mm/s, so the gate opens at 225 mm, 75 mm short of the gate at 300 mm. The 1 ms plant tick makes it 74 or 75 | Sim |
| F2 | The encoder rung opened the gate **within 2 mm** of the gate and the box was diverted | +0 to +2 mm, 10 boxes in 5 runs | same runs, beats 2 and 4 ("Gate on target (+2 mm)") | Sim |
| F2a | "within **20 mm**" on the operator screen | the divert window, not a measurement | `config/line.conf` `divert_window_mm = 20`: a box counts as diverted if the gate is out while its leading edge is between 300 and 320 mm (`plant/lineplant.c`, the judging loop). The README and film use F2, the measured offset | Sim |
| F3 | Kill the runtime and the outputs are **safe in under 0.2 ms** (motor off, gate home) | 0.092 to 0.169 ms, median 0.129 ms, 18 kills on the simulated line on QEMU; 13 of the 18 ran with every CPU busy. No load: 0.129 to 0.147 ms, 5 kills. Every CPU busy: 0.092 to 0.169 ms, 13 kills (10 on 2026-12-03, 3 on 2026-12-04). All 18 by lineplant's close handler (F22) | `supervisor/linekill` kills the runtime with `kill -9`, then prints the time from its own `kill()` to the safe-state timestamp and which path set it (`supervisor/linekill.c:25-38`). Runs: [docs/evidence/close-path.txt](docs/evidence/close-path.txt), 2026-12-03 (5 kills with no load, 10 with `cpuload` on both CPUs at SCHED_RR 9), and [docs/evidence/change-under-load.txt](docs/evidence/change-under-load.txt), 2026-12-04 (3 kills under the same load, the current build). On the Pi, the pins change at lineplant's next 1 ms tick, so add up to 1 ms there | Sim |
| F3a | The supervisor's own path, kept as the second line | 0.594 and 0.615 ms, 2 kills, with the close path switched off (`QNX_SAFE_ON_CLOSE=0`) or with no `/dev/plc` owner (`QNX_IO_DEVCTL=0`), both in `docs/evidence/close-path.txt`. Before the close path existed: 0.569 to 0.955 ms, 5 kills, no load; 0.962 and 1.035 ms, 2 kills, every CPU busy | the supervisor wakes from `waitpid()` (`supervisor/linesup.c:210`) and sets the safe state (`include/line.h:214`) unless lineplant already did (`supervisor/linesup.c:212-219`). Same evidence file; the older runs in [docs/evidence/demo-sim-5-runs.txt](docs/evidence/demo-sim-5-runs.txt) and [docs/evidence/scan-under-load.txt](docs/evidence/scan-under-load.txt) | Sim |
| F4 | After a restart the belt **waits for a person to press Start** | always, unless `resume_after_restart = auto` | `config/line.conf`; `supervisor/linesup.c:109-125`; demo-sim beat 4 checks it | Sim |
| F5 | A program change happens **in the same process**, and **the belt keeps moving** | same pid in 5 of 5 runs; belt never off in 84 to 97 samples per run | `qnx/load-program.sh`; demo-sim beat 2 compares the `plc_main` pid before and after, and samples the belt from the HMI backend every 50 ms through the swap | Sim |
| F6 | During a program change the scan **pauses about 0.6 s** while the outputs hold their last values | 614 to 633 ms, 8 changes | lineplant measures it from the runtime's last and first scan around the swap and logs "Program changed. Scan paused N ms" (`plant/lineplant.c:212-235`). With `HOLD=0` the outputs drop to 0 for that time, which is OpenPLC's own STOP behaviour | Sim |
| F7 | A box that reaches the arrival beam during those 0.6 s is not seen by either program | by design of the swap | the old program is stopped and the new one has not started. Don't change programs with a box between the beam and the gate | Sim |

## Real-time

| ID | Claim, as worded | Value | Source | Sim/HW |
|---|---|---|---|---|
| F8 | The ladder program scans **every 10 ms** | 10 ms | the Editor project's task (`editor-projects/gate_time/gate_time/project.json`: `"interval": "T#10ms"`, `"priority": 1`); `plc_main.log`: "GCD master-tick dispatcher running (base tick 10000000 ns)" | Sim |
| F9 | OpenPLC's scan task runs at **SCHED_FIFO 48**, its dispatcher at **98**, its watchdog at **99**; the supervisor starts the runtime at **SCHED_FIFO 20** | as stated | `pidin -p plc_main` on the target (20f, 99f, 98f, 48f); OpenPLC sets 48/98/99 itself (upstream `core/src/plc_app/task_policy.h`, `plc_state_manager.cpp`); linesup spawns at `runtime_priority` (`supervisor/linesup.c:181-193`, `config/line.conf`) | Sim |
| F10 | With every CPU busy for 10 minutes, **0 of 60,328 scans were late**; the scan period stayed between **9.68 and 10.31 ms** | late = OpenPLC's own `overruns` (a scan that ended after its next start was due). Start latency against the schedule 0.74 to 1.105 ms (average 0.798). Longest scan 0.055 ms | `qnx/scan-under-load.sh` (2026-12-02 23:26-23:46): `cpuload` on both CPUs at SCHED_RR 9 (`top`: 98.8% user), then the runtime's own `STATS`. Full output: [docs/evidence/scan-under-load.txt](docs/evidence/scan-under-load.txt) | Sim (QEMU), to be run again on the Pi |
| F10b | The same loaded 10 minutes **after the I/O moved to `devctl()`** (F21): **0 of 60,329 scans late** | period 3.79 to 16.26 ms (average 10.00); start latency 0.38 to 6.69 ms (average 0.457); longest scan 0.139 ms | `qnx/scan-under-load.sh`, 2026-12-03 00:09-00:19 ([docs/evidence/scan-under-load-devctl.txt](docs/evidence/scan-under-load-devctl.txt)). The wider range comes from OpenPLC's dispatcher (FIFO 98) waking up to 6.6 ms late at least once; the dispatcher sends no `devctl()`, so my reading is host noise, not the new path. Not tested: one run each is not enough to tell | Sim (QEMU), to be run again on the Pi |
| F10a | The same 10 minutes **with no load** (the control) | 9 late scans of 60,204; period 1.03 to 50.6 ms; start latency up to 41.1 ms | same file, second run. The loaded run was steadier than the idle one. My reading, not tested: an idle virtual CPU gets descheduled by the host and woken late, while a busy one keeps running. A second QEMU VM was running on the same laptop at the start of this run. This is why every timing here gets measured again on the Pi | Sim (QEMU) |
| F11 | With every CPU busy at priority 9, **a program change still goes through in the same process, with the same pause as without load**, and a killed runtime is restarted and scanning again | scan paused 611 to 631 ms, 6 of 6 changes, same pid; restarted and scanning 1657.5 to 1661.4 ms after the kill, 3 kills (1500 ms of that is the supervisor's `restart_delay_ms`) | `qnx/load-program.sh` and `bin/linekill -w 4000` with `cpuload` on both CPUs at SCHED_RR 9, 2026-12-04 ([docs/evidence/change-under-load.txt](docs/evidence/change-under-load.txt)). OpenPLC's state-change thread runs at SCHED_OTHER priority 10 on QNX (`patches/openplc-runtime/0001`, what PR 288 proposes upstream), the level ordinary threads run at, so a load at 9 does not hold it back: `pidin` shows it `10o` during the change. Before 0001 used 10 it used QNX's minimum, 1: the thread sat `1o READY` below the load, the change never finished and the supervisor's watchdog stopped the runtime ([docs/evidence/scan-under-load.txt](docs/evidence/scan-under-load.txt), end). Not tested: a load at priority 10 or above | Sim |

## The port

| ID | Claim, as worded | Value | Source | Sim/HW |
|---|---|---|---|---|
| F12 | OpenPLC's host tests on QNX: **25 of 25 pass** | 9 core host tests (`tests/host/run.sh`'s list), the HMI plugin test and its 15 manifest variants | `qnx/upstream-tests.sh run`, 2026-12-02, and again 2026-12-04 after patch 0005 was limited to QNX; summary in [docs/evidence/upstream-tests.txt](docs/evidence/upstream-tests.txt). Built as upstream's scripts build them, with q++, `-D_QNX_SOURCE` and `-lsocket`. Without patch 0004 or 0005: 9 of 25. **Not run:** the Unity/CMock tests in `tests/*.c` (need Ceedling, not in upstream's tree or on this machine), the host build-script checks, the sanitizer variant and the Python suites | QEMU target |
| F13 | The runtime is OpenPLC Runtime **v4.4.0**, unmodified apart from **5 patches** | `4bae930` | `scripts/upstream.env`; `patches/openplc-runtime/0001-0005`; [UPSTREAM.md](UPSTREAM.md). 0004 and 0005 are not sent upstream yet | - |
| F14 | Sent upstream: **1 pull request, 2 issues** to OpenPLC, **1 build recipe** to qnx-ports | all open. The maintainers acknowledged issues 286 and 287 on 2026-12-03 and invited a PR on 286; PR 288 and build-files PR 357 have no comments or reviews yet (checked 2026-12-04 11:40) | https://github.com/Autonomy-Logic/openplc-runtime/pull/288, issues 286 and 287, https://github.com/qnx-ports/build-files/pull/357 (`gh api`) | - |
| F15 | It builds for **x86_64 and aarch64le** | both build with 0 warnings | `make -C qnx`. **The aarch64le build has not run on a Pi yet** | - |
| F16 | The rungs were **drawn as ladder in the OpenPLC Editor format and compiled by the Editor** | Editor v4.4.0 `--cli compile` | `qnx/build-program.sh`. The project files were written by `editor-projects/ldgen.py`, not drawn by hand in the Editor's window yet | - |

## QNX features used

| ID | Claim | Where |
|---|---|---|
| F17 | `/dev/plc` is a QNX resource manager: `cat /dev/plc` prints the line's I/O in plain words, `echo box > /dev/plc` places a box | `plant/lineplant.c:636-648` (`dispatch_create`, `iofunc_attr_init`, `resmgr_attach`), read and write handlers above it. Its thread runs at SCHED_FIFO 49, above OpenPLC's scan task (`plant/lineplant.c:662`) |
| F18 | The plant ticks on a 1 ms QNX timer pulse at SCHED_FIFO 60 | `plant/lineplant.c:321-332` (`ChannelCreate`, `SIGEV_PULSE_INIT`, `timer_create`, `MsgReceivePulse`) |
| F19 | The supervisor's watchdog runs on a 5 ms timer pulse at SCHED_FIFO 50 | `supervisor/linesup.c:64-74` |
| F20 | The runtime, the plant, the supervisor and the HMI server are separate processes. When the runtime dies, the others keep running | demo-sim beat 3: `kill -9` of `plc_main`; `pidin` |
| F21 | The runtime moves its I/O with **two `devctl()` messages per scan** to `/dev/plc`, and **does not map the line's shared block** | inputs at the start of the scan, outputs at the end (`qnx/plugins/conveyor_plugin.c:159-215`; `include/plcdev.h`); lineplant's handler (`plant/lineplant.c:407-442`) accepts outputs only from the connection that claimed them. demo-sim checks `pidin -p plc_main mem` shows no `openplc_line` mapping and `cat /dev/plc` shows the owner, on every run. `QNX_IO_DEVCTL=0` brings back the old shared-block path (one run in the evidence file, all beats pass) |
| F22 | When the runtime's connection to `/dev/plc` closes, for any reason, **lineplant makes the outputs safe itself**, before the supervisor hears about it | `io_close_ocb` handler, `plant/lineplant.c:376-404`. The kernel closes a dead process's files, so `kill -9` reaches it. The owner is tracked by its open (an extended OCB that saves the opener's pid, `plant/lineplant.c:47-52`, `351-360`); the plugin opens with `O_CLOEXEC` and never dups the descriptor (`qnx/plugins/conveyor_plugin.c:44-59`). Times in F3. `QNX_SAFE_ON_CLOSE=0` switches it off. During an announced program change (F5) the runtime reloads its plugins, so that close is expected and the hold covers it (`plant/lineplant.c:376-404`, the `hold_req` test); a runtime that dies in that window is caught by the supervisor's `waitpid()` |

## On the Raspberry Pi 5

Placeholders. Each row gets its value from the run named in "How to get it" on the Pi and the real belt; until then the value is `[HW pending]` and nothing here may be quoted. The Sim rows above are measured again on the Pi and marked HW when they are.

| ID | Claim, as worded | Value | How to get it | Sim/HW |
|---|---|---|---|---|
| P1 | The aarch64le build runs on the Pi 5 under the QNX quick start image | [HW pending] | `qnx/pi-check.sh` step 1, `QNX_BOARD=pi qnx/deploy.sh` | HW |
| P2 | lineplant drives the pins through QNX's `rpi_gpio` resource manager (`/dev/gpio/msg`): an output toggles, both beams read clear and blocked | [HW pending] | `qnx/pi-check.sh` steps 2 to 4 | HW |
| P3 | Encoder channel A edges per roller turn | [HW pending] | `qnx/calibrate.sh turns` (10 turns by hand) | HW |
| P4 | mm of belt per encoder count, and the belt speed at `motor_duty_pct` | [HW pending] | `qnx/calibrate.sh travel` (a 3 s run, the distance a mark moved) | HW |
| P5 | Every encoder edge is counted at full belt speed | [HW pending] | the logic analyzer's count on header pin 11 against lineplant's `encoder` over the same run | HW |
| P6 | The gate servo runs on `rpi_gpio`'s PWM (or on pulses lineplant times, if PWM is refused) | [HW pending] | `qnx/pi-check.sh` step 6; `cat /dev/plc` line `plant` | HW |
| P7 | Gate swing time, from the divert command to the paddle across the belt | [HW pending] | `qnx/calibrate.sh swing` (entered from a phone slow-motion count: the gate arm sits above both beams) | HW |
| P8 | Arrival beam to gate, measured by the encoder | [HW pending] | `qnx/calibrate.sh gate` | HW |
| P9 | Kill the runtime and lineplant has **written motor off and gate home to the pins** within a stated time | [HW pending] | `qnx/pi-check.sh` step 7 (`bin/linekill`, line `pins written safe`) | HW |
| P10 | After that kill the belt stops: encoder edges per second before and after | [HW pending] | `qnx/pi-check.sh` step 7 | HW |
| P11 | What `rpi_gpio` does with the pins when lineplant itself is killed with SIGKILL | [HW pending] | `KILL_PLANT=1 qnx/pi-check.sh 8` | HW |
| P12 | F1 and F2 on the real belt: where the timer rung and the encoder rung open the gate | [HW pending] | `QNX_BOARD=pi qnx/line-up.sh start gate_time`, then `gate_position`; boxes placed by hand | HW |
| P13 | F10 on the Pi: late scans with every CPU busy | [HW pending] | `QNX_BOARD=pi qnx/scan-under-load.sh` | HW |

## What "safe" means here

A software latch in the line's shared memory block (`include/line.h:214`, `line_force_safe`). lineplant sets it when the runtime's `/dev/plc` connection closes (F22); the supervisor sets it when `waitpid()` reports the runtime gone or its scan stalls (F3a). While the latch is set, lineplant drives the motor output to off and the gate to home on every 1 ms tick (`plant/lineplant.c:240-244`). With `plant = pi`, the close handler also writes the pins itself before it returns: DRV8871 IN1 and IN2 low (the motor coasts) and the servo's home pulse width (`plant/lineplant.c:364-371`, `plant/pi_io.c:315-325`); the servo then needs its swing time to get home, and nothing reads its position back (P9 to P11, HW pending). That is all it is. It is not a safety function: it is not certified and nothing checks it independently. The block is now mode 0600 and the runtime no longer maps it (F21), but `plc_main` still runs as root, so the operating system does not yet stop it from opening the block; running it as its own user is the next step and is not done. On a real machine, an emergency stop and guarding stay in hardware.

## Never claimed

- That this is safety-rated or certified, or a safety PLC.
- Any speed comparison between QNX and another operating system. Every number here is this project's own, on this setup.
- That the scan is driven by a QNX timer pulse. OpenPLC's own dispatcher times the scan with `clock_nanosleep`. Timer pulses drive the plant and the supervisor (F18, F19).
- That anything has run on the Pi or a real belt.
