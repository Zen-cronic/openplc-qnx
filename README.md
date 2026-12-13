# Latcho

Crashed factory software shouldn't keep a belt running. On QNX 8.0, the open-source OpenPLC runtime stays on time under load, and if it crashes, a QNX resource manager stops the belt.

![A simulated plant floor at night, with Conveyor 1 lit in the middle. Its PLC runtime runs on QNX 8.0: terminate it and the belt stops](docs/img/floor-hero.webp)

I ported the OpenPLC runtime, the open-source PLC software, to QNX 8.0 and run a sorting conveyor with it. A PLC (programmable logic controller) is the computer that runs a machine.

Terminate the runtime, even with `kill -9`, and the QNX kernel closes its connection to the outputs. lineplant, the process that owns them, turns the motor and gate off a median **0.15 ms** later, inside one 10 ms scan ([F3](FACTS.md#the-line)). The belt then stays stopped until a person presses Start.

Watch the demo video: [VIDEO LINK]

Two PLC words used below: a **scan** is one pass of the PLC program (read the sensors, run every rule, set the outputs), every 10 ms here. A **rung** is one rule in a ladder program, the drawing language most PLC programs are written in.

It's for controls integrators who build small sorting and packaging lines, and for college labs that teach ladder logic. Today it runs on a simulated conveyor in a QNX 8.0 virtual machine. Next is a Raspberry Pi 5 bench rig with a real gate servo ([docs/raspberry-pi.md](docs/raspberry-pi.md)). {PI_BENCH} For integrators, there's a [one-page datasheet](docs/integrator-datasheet.md).

## How it works

![How Latcho runs on QNX 8.0, drawn as a night shop floor. Three cabinets stand on the QNX 8.0 microkernel: linesup, the supervisor, plc_main, the OpenPLC runtime, and lineplant, the resource manager on /dev/plc that owns the conveyor's motor and gate. The OpenPLC Editor compiles the ladder program. Every 10 ms scan, plc_main swaps inputs and outputs with lineplant. When plc_main is terminated, the kernel closes its connection and lineplant turns the outputs off, a median 0.15 ms later on the simulated line. linesup restarts the runtime, and the belt waits until a person presses Start on the operator screen](docs/architecture.png)

The outputs belong to lineplant, not to the runtime, so a crashed runtime can't leave the motor running. More on the processes, the ladder programs and the words used: [docs/how-it-works.md](docs/how-it-works.md).

## QNX features used

Beyond cars, QNX says it is pursuing robotics and industrial automation ([QNX, 2026-10-20](https://qnx.software/en/press-release/2026/blackberry-qnx-royalty-backlog-exceeds-1-2-billion)). A PLC on a factory line has to keep its scan timing when the controller is busy, and stop predictably when its own software fails. Every number below is from a simulated line in QEMU. Each F number is a row in [FACTS.md](FACTS.md) that says how it was measured and how to measure it again.

| QNX feature | What it does here | Proof |
|---|---|---|
| Resource manager | lineplant serves `/dev/plc` and owns the line's outputs. `cat /dev/plc` prints the I/O in plain words | `plant/lineplant.c:695-720`, [F17](FACTS.md#qnx-features-used) |
| Kernel closes a dead process's files (`io_close_ocb`) | When the runtime's connection closes, even after `kill -9`, lineplant turns the outputs off itself: a median 0.15 ms, 0.096 to 4.09 ms over 205 terminations | `plant/lineplant.c:427-455`, [F3](FACTS.md#the-line), [F22](FACTS.md#qnx-features-used) |
| Message passing (`devctl()`) | The runtime moves its I/O in two messages per scan and never maps the line's memory | `qnx/plugins/conveyor_plugin.c:159-215`, [F21](FACTS.md#qnx-features-used) |
| SCHED_FIFO priorities and priority inheritance | OpenPLC's scan task runs at 48, its I/O dispatcher at 98, its watchdog at 99. lineplant serves the I/O at the sender's 98. With every CPU busy for 10 minutes, 0 of 60,347 scans started late | `supervisor/linesup.c:237-251`, [F9](FACTS.md#real-time), [F10](FACTS.md#real-time), [F28](FACTS.md#qnx-features-used) |
| Timer pulses | The line ticks on a 1 ms pulse at FIFO 60. The supervisor's watchdog checks the scan on a 5 ms pulse at FIFO 50 | `plant/lineplant.c:372-383`, `supervisor/linesup.c:73-83`, [F18, F19](FACTS.md#qnx-features-used) |
| Process abilities and secpol | The runtime runs as user `plc`, not root. Under an enforced security policy each process has its own type, and `plc_main_t` is refused FIFO 100, `setuid(0)` and I/O privileges | `include/runas.h:42-63`, `qnx/secpol/line.policy`, [F25, F29](FACTS.md#qnx-features-used) |
| io-sock | OpenPLC's own Modbus TCP server runs inside the runtime and serves the line over QNX's network stack. Upstream's Modbus tests pass 69 of 73 | `qnx/modbus.sh`, [F27](FACTS.md#the-port) |
| Kernel event trace (`tracelogger`) | Two terminations as the kernel recorded them: lineplant gets the close 165 to 175 µs after `SignalKill()`, and the supervisor wakes at 2.0 to 2.3 ms | `qnx/trace/capture.sh`, [F28](FACTS.md#qnx-features-used) |

The security calls the code makes:

| Call | What it does here | Where |
|---|---|---|
| secpol types | Each process runs as its own type: `plc_main_t`, `lineplant_t`, `linesup_t`, `hmi_server_t`. Enforced on a second QEMU image | `qnx/secpol/line.policy`, [run](docs/evidence/secpol-2026-12-12.txt), [F29](FACTS.md#qnx-features-used) |
| `secpol_posix_spawnattr_settypeid()` | linesup starts the runtime as `plc_main_t` | `include/runas.h:70-79` |
| `posix_spawnattr_setcred()` | The runtime starts as user `plc`, not root | `include/runas.h:62`, [F25](FACTS.md#qnx-features-used) |
| `procmgr_ability()` | The runtime keeps priorities 1 to 99 and memory locking. A test process asking for I/O privileges is refused | `include/runas.h:47`, `qnx/tools/privcheck.c:81`, [F26](FACTS.md#qnx-features-used) |
| `resmgr_attach()` | lineplant registers `/dev/plc`, read-write for root and the `plc` group only | `plant/lineplant.c:720` |

It runs other people's programs too: 10 of 10 OpenPLC projects published on GitHub ran on QNX with every checked output right at every scan ([F23](FACTS.md#the-port)). The full table, with every number's range, is in [docs/how-it-works.md](docs/how-it-works.md#qnx-features-used-in-full).

## What you see

### Stop the line and time it

![Conveyor 1 in 3D, stopped. A red panel says Outputs off: motor off and gate closed 0.151 ms after terminate, one of the 205 measured runs](docs/img/line-stopped.webp)

Press Terminate the runtime and the motor and gate go off. Each press shows one of the 205 measured times. The page replays recordings from the QNX virtual machine in your browser.

### The operator screen

![The line's operator screen, live from the QNX target. The encoder rung has just diverted box 5 on target, after the timer rung missed box 4 by 75 mm](docs/img/hmi-live.webp)

The timer rung opens the gate 74 to 75 mm early when the belt slows, and the box goes past ([F1](FACTS.md#the-line)). The encoder rung, loaded into the same running process, opens it within 2 mm and the box is diverted into the bin ([F2, F5](FACTS.md#the-line)).

### Every termination, timed

![205 measured terminations stacked on a 10 ms ruler. Median 0.151 ms, slowest 4.09 ms, all inside one 10 ms scan](docs/img/termination-times.webp)

Every recorded termination counts. The slow ones came when the laptop under the virtual machine was busy ([Timing on QEMU](FACTS.md#timing-on-qemu)).

The demo in four steps, all checked by `qnx/demo-sim.sh` ([beat by beat](docs/how-it-works.md#the-demo-beat-by-beat)):

1. The timer rung misses a box when the belt slows.
2. One command swaps in the encoder rung, in the same process. The next box is diverted.
3. The runtime is terminated. lineplant turns the outputs off and the belt stops.
4. The supervisor restarts the runtime. The belt waits until Start is pressed.

## Try it

You need a Linux x86_64 computer with KVM and a free QNX Everywhere licence. Setting it up takes about an hour. The full steps, including the QEMU image, are in [docs/run.md](docs/run.md).

```bash
source ~/qnx800/qnxsdp-env.sh
scripts/fetch-upstream.sh     # OpenPLC at the pinned commit, with patches/
make -C qnx                   # x86_64 and aarch64le
KEEP=1 qnx/demo-sim.sh        # the four steps, ends with ALL BEATS PASS
```

The operator screen is then at `http://<target-ip>:8080/`. For the Raspberry Pi 5 bench rig, see [docs/raspberry-pi.md](docs/raspberry-pi.md).

## Known limits

The ones you'd hit first. Every timing in this README is from a simulated line, on my own setup.

- **The conveyor is simulated**, in a QNX 8.0 virtual machine on a laptop.
- **The Raspberry Pi 5 bench build hasn't run on a Pi yet.** It has run only on the virtual machine.
- **OpenPLC's web server and upload page aren't ported.** Programs are compiled on the host and loaded with `qnx/load-program.sh`.
- **The timings move with the laptop's load** ([Timing on QEMU](FACTS.md#timing-on-qemu)).
- **"Safe" is a software latch, not a certified safety function.** On a real machine the emergency stop stays in hardware.

<details>
<summary>All known limits</summary>

- On the Pi 5 bench rig the motor light, the gate servo and two break-beams are real. The belt, encoder and boxes stay simulated. The bench backend has run only against my stand-in for QNX's `rpi_gpio` (`qnx/tools/fake_rpi_gpio.c`), and guesses about `rpi_gpio` are marked `[unverified]` in `plant/pi_io.c`.
- On the bench, "gate closed" means the closed pulse was sent. The servo has no position feedback.
- The 0.15 ms median is the time until lineplant sets a flag that keeps the motor and gate off. The simulated belt stops at the next 1 ms tick. Nothing certifies it ([what "safe" means here](FACTS.md#what-safe-means-here)).
- With the laptop quiet: 0.099 to 0.155 ms over 15 terminations. With every laptop core busy and the VM idle: up to 3.61 ms. Every recorded termination is in the range, and the Pi's numbers will replace these ([Timing on QEMU](FACTS.md#timing-on-qemu)).
- lineplant and the supervisor still run as root, to attach `/dev/plc` and to start the runtime as another user. The runtime and the screen's server run as their own users ([F25, F26](FACTS.md#qnx-features-used)).
- A dead runtime's close is served at the dying sender's priority, 10, not at the FIFO 49 of lineplant's `/dev/plc` thread. The load tests ran at 9, and work above 10 is untested ([F28](FACTS.md#qnx-features-used)).
- `QNX_IO_DEVCTL=0` (shared memory again) and `QNX_SAFE_ON_CLOSE=0` (the supervisor alone makes the outputs safe, a median 0.68 ms, [F3a](FACTS.md#the-line)) turn the new paths off. `qnx/demo-sim.sh` passes either way.
- Until 2026-12-09 the encoder rung tracked one box at a time. Now every box 45 mm or more behind the one ahead is diverted. The timer rung still tracks one box, as drawn ([F24](FACTS.md#the-line)).
- A program change pauses the scan for about 0.6 s. The outputs hold and the belt keeps moving, so a box reaching the arrival beam then is missed. The change runs at priority 10, untested against load at 10 or above ([F6](FACTS.md#the-line), [F11](FACTS.md#real-time)).
- Not every upstream test runs. The 25 host tests pass after two small patches, the Unity/CMock tests need Ceedling, which I haven't installed, and 4 of 73 Modbus cases fail the same way as on upstream's development branch ([pull request 227](https://github.com/Autonomy-Logic/openplc-runtime/pull/227), [F27a](FACTS.md#the-port)).
- One demo run in an earlier close-path set failed a check: the belt was held, but the supervisor's state read `RESTARTING`. Both causes were fixed and the set passed 7 of 7 ([runs that failed](FACTS.md#runs-that-failed)).
- The rungs weren't drawn by hand in the Editor's window. `editor-projects/ldgen.py` writes them in the Editor's format, and the Editor's own CLI compiles them.
- Without its web server the runtime logs a harmless `Log socket connection failed` each second. OpenPLC's Python plugins do run. Modbus has been read from, not written to. There's no EtherCAT.
- Every timing here is this project's own, on my setup. None is a comparison with another operating system.
- Built with an AI coding agent. Claude Code did most of the typing, and every claim had to survive a run on the QNX target ([how it was built](docs/how-it-works.md#how-this-was-built)).

</details>

## Upstream contributions

Three pull requests and two issues to OpenPLC ([PR 288](https://github.com/Autonomy-Logic/openplc-runtime/pull/288), [PR 293](https://github.com/Autonomy-Logic/openplc-runtime/pull/293), [PR 290](https://github.com/Autonomy-Logic/openplc-runtime/pull/290), [286](https://github.com/Autonomy-Logic/openplc-runtime/issues/286), [287](https://github.com/Autonomy-Logic/openplc-runtime/issues/287)), and a build recipe for QNX's open-source ports ([build-files PR 357](https://github.com/qnx-ports/build-files/pull/357)). All four pull requests are open. The OpenPLC project replied to both issues and invited a pull request on each. All five patches are in pull requests ([UPSTREAM.md](UPSTREAM.md), [F14](FACTS.md#the-port)).

## Licence

GPL-3.0-only, the same as OpenPLC Runtime. The STruC++ runtime headers used by the program modules carry their runtime exception. The 3D view uses three.js 0.187.0, vendored unchanged in `hmi/vendor/three/` under its MIT licence.
