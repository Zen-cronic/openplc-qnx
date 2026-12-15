[Version française](README.fr.md)

# Latcho, the OpenPLC runtime on QNX 8.0

Crashed factory software shouldn't keep a belt running. On QNX 8.0, the open-source OpenPLC runtime stays on time under load, and if it crashes, a QNX resource manager stops the belt.

**Live site:** [latcho.vercel.app](https://latcho.vercel.app) (English) and [latcho.vercel.app/fr/](https://latcho.vercel.app/fr/) (Français).

Latcho is a port of OpenPLC Runtime v4.4.0 to QNX 8.0. OpenPLC is open-source software for a PLC (programmable logic controller, the computer that runs a machine). Latcho runs a sorting conveyor, and a separate process owns the motor and gate.

![The landing page: a simulated plant floor at night, with Conveyor 1 lit in the middle and its tag reading Outputs off. Its PLC runtime runs on QNX 8.0: terminate it and the belt stops](docs/img/floor-hero.webp)

Latcho is built for controls integrators who put together small sorting and packaging lines, and for teaching labs for ladder logic (the drawing language most PLC programs are written in). Today it runs on a simulated conveyor in a QNX 8.0 virtual machine. Next is a Raspberry Pi 5 bench rig with a real gate servo ([docs/raspberry-pi.md](docs/raspberry-pi.md)). Integrators can read the [one-page datasheet](docs/integrator-datasheet.md).

A PLC program runs in a repeating **scan** (read sensors, run every rule, set outputs), every 10 ms here. Each rule in a ladder program is a **rung**. Every measurement below comes from the simulated conveyor in a QNX 8.0 virtual machine:

- **Stops when terminated:** Terminate the runtime, even with `kill -9`, and the QNX kernel closes its connection so lineplant turns the motor and gate off a median **0.151 ms** later, over **205** terminations ([F3](FACTS.md#the-line), [F22](FACTS.md#qnx-features-used)). The belt stays stopped until a person presses Start.
- **Why Latcho stops from the close handler:** When the runtime ends, QNX closes its connection, and that close runs lineplant's handler. Latcho's handler turns the outputs off a median 0.151 ms after termination. With the handler out of use, Latcho's supervisor has to notice first, and the median is **0.68 ms**, over 12 terminations on the same virtual machine ([F3a](FACTS.md#the-line)).
- **Stops for 36 hours straight:** A 36-hour stop test terminated the runtime every 5 minutes, with both CPUs of the virtual machine busy. **423 of 423** passed ([F30](FACTS.md#real-time)).
- **Stops on crashes:** In a crash test (abort, segfault and bus error, 5 runs each), the outputs latched off in **0.11 to 0.16 ms**, **15 of 15** ([F32](FACTS.md#the-line)).
- **Stays on time under load:** With every CPU busy for 10 minutes, **0 of 60,347** scans started late ([F10](FACTS.md#real-time)).
- **Swaps rungs live:** On a slowed belt, the timer rung opens the gate **74 to 75 mm** early and misses the box ([F1](FACTS.md#the-line)). Swapping in an encoder rung (counting belt travel instead of time) inside the same running process opens the gate within **2 mm** and diverts the box ([F2, F5](FACTS.md#the-line)).
- **Runs other people's programs and Modbus:** **10 of 10** published GitHub OpenPLC projects ran on QNX with every checked output right at every scan ([F23](FACTS.md#the-port)). OpenPLC's Modbus TCP server (a standard factory network protocol) passes **69 of 73** upstream tests on QNX ([F27](FACTS.md#the-port)).
- **Runs without root:** The runtime runs as user `plc`, not root, and under an enforced QNX security policy it is refused FIFO priority 100, `setuid(0)` and I/O privileges ([F25, F29](FACTS.md#qnx-features-used)).

**Demo video (2 min 44 s):** [watch on YouTube](https://youtu.be/LxntxIsYqHk) ([French version, 2 min 55 s](https://youtu.be/2iH5s6TG5Sg))

To check these claims, run the four-step demo yourself under [Try it](#try-it) (full setup in [docs/run.md](docs/run.md)), or inspect the measurement commands and logs behind every F-number in [FACTS.md](FACTS.md).

## How it works

![How Latcho runs on QNX 8.0, drawn as a night shop floor. Three cabinets stand on the QNX 8.0 microkernel: linesup, the supervisor, plc_main, the OpenPLC runtime, and lineplant, the resource manager on /dev/plc that owns the conveyor's motor and gate. The OpenPLC Editor compiles the ladder program. Every 10 ms scan, plc_main swaps inputs and outputs with lineplant. When plc_main is terminated, the kernel closes its connection and lineplant turns the outputs off, a median 0.15 ms later on the simulated line. linesup restarts the runtime, and the belt waits until a person presses Start on the operator screen](docs/architecture.png)

![The program area of the OpenPLC Editor. A table lists the variables Arrival, GateBeam, Run, Encoder and Motor with their types and addresses. Three ladder rungs sit below it. In rung 1, the Run contact drives the Motor coil. In rung 2, a box that breaks the arrival beam has its gate position queued, the encoder count plus 3000 (300 mm). Rung 3 moves the back of the queue on by one](docs/img/openplc-editor.webp)

The sorting program, open in the OpenPLC Editor. A script writes the ladder project, and the Editor compiles it to C++ for the QNX build.

More on the processes, the ladder programs and the words used: [docs/how-it-works.md](docs/how-it-works.md).

## The QNX idea and how AI was used

The runtime doesn't own the outputs. The motor and gate belong to lineplant, a separate QNX resource manager, and the runtime reaches them through one open connection to `/dev/plc`. When the runtime ends for any reason, even `kill -9`, the QNX kernel closes that connection, and the close is the stop signal: lineplant turns the outputs off itself, without waiting for another process to notice ([F22](FACTS.md#qnx-features-used)).

An AI coding agent, Claude Code, built and tested the port: the build files and patches, the plant, the supervisor and the measurement scripts. The ladder rungs weren't drawn by hand in the Editor's window. A script, `editor-projects/ldgen.py`, writes them in the OpenPLC Editor's project format, and the Editor's own CLI compiles them ([F16](FACTS.md#the-port)). Every claim was checked by a run on the QNX target and recorded in [FACTS.md](FACTS.md) with the command and log to run it again ([how it was built](docs/how-it-works.md#how-this-was-built)).

## QNX features used

Beyond cars, QNX says it is pursuing robotics and industrial automation ([QNX, 2026-10-20](https://qnx.software/en/press-release/2026/blackberry-qnx-royalty-backlog-exceeds-1-2-billion)). A factory PLC must keep its scan on time when the controller is busy, and stop predictably when its own software fails. Every number below comes from a simulated line in a QEMU virtual machine. Each F-number links to a row in [FACTS.md](FACTS.md) with how it was measured and how to measure it again.

| QNX feature | What it does here | Proof |
|---|---|---|
| Resource manager | Keeps motor and gate control outside the runtime. lineplant acts as a device file at `/dev/plc` (a resource manager, a user-space process behind a file path), and `cat /dev/plc` prints the line's inputs and outputs in plain words | `plant/lineplant.c:695-720`, [F17](FACTS.md#qnx-features-used) |
| Kernel closes a dead process's files (`io_close_ocb`) | Turns the outputs off in a median 0.15 ms (0.096 to 4.09 ms over 205 terminations) even after `kill -9`. When the runtime dies, the QNX kernel invokes lineplant's close callback (`io_close_ocb`) so lineplant shuts the motor and gate off itself | `plant/lineplant.c:427-455`, [F3](FACTS.md#the-line), [F22](FACTS.md#qnx-features-used) |
| Message passing (`devctl()`) | Keeps the runtime out of the line's memory. The runtime swaps inputs and outputs in two `devctl()` device-control messages per scan and never maps the line's shared memory | `qnx/plugins/conveyor_plugin.c:159-215`, [F21](FACTS.md#qnx-features-used) |
| SCHED_FIFO priorities and priority inheritance | With every CPU busy for 10 minutes, 0 of 60,347 scans started late. Fixed real-time priorities (`SCHED_FIFO`, higher numbers preempt lower ones) put OpenPLC's scan at 48, its I/O dispatcher at 98 and its watchdog at 99. Priority inheritance makes lineplant answer at the sender's 98 | `supervisor/linesup.c:246-260`, [F9](FACTS.md#real-time), [F10](FACTS.md#real-time), [F28](FACTS.md#qnx-features-used) |
| Timer pulses | Drives the plant and watchdog on steady schedules without polling. Short non-blocking kernel notifications (pulses) tick the line every 1 ms at FIFO 60 and run the supervisor's watchdog every 5 ms at FIFO 50 | `plant/lineplant.c:372-383`, `supervisor/linesup.c:73-83`, [F18, F19](FACTS.md#qnx-features-used) |
| Process abilities and secpol | Strips root from the runtime and confines each process to what it needs. Per-process abilities let user `plc` run without root. Under an enforced security policy (`secpol`, which gives each process a restricted type), `plc_main_t` is refused FIFO 100, `setuid(0)` (root) and I/O privileges | `include/runas.h:42-63`, `qnx/secpol/line.policy`, [F25, F29](FACTS.md#qnx-features-used) |
| io-sock | Serves live line state over Modbus TCP and passes 69 of 73 upstream Modbus tests. OpenPLC's built-in Modbus server runs inside the runtime over `io-sock`, QNX's network stack | `qnx/modbus.sh`, [F27](FACTS.md#the-port) |
| Kernel event trace (`tracelogger`) | Proves lineplant receives the close before the supervisor wakes. Across two terminations recorded by `tracelogger` (QNX's kernel event recorder), lineplant gets the close 165 to 175 µs after `SignalKill()` (the termination call), and the supervisor wakes at 2.0 to 2.3 ms | `qnx/trace/capture.sh`, [F28](FACTS.md#qnx-features-used) |

The security calls the code makes:

| Call | What it does here | Where |
|---|---|---|
| secpol types | Confines each process to its own security policy type (`plc_main_t`, `lineplant_t`, `linesup_t`, `hmi_server_t`), enforced on a second QEMU image | `qnx/secpol/line.policy`, [run](docs/evidence/secpol-2026-12-12.txt), [F29](FACTS.md#qnx-features-used) |
| `secpol_resmgr_attach()` | On the policy image, lets the policy set `/dev/plc`'s owner, group and mode when lineplant binds the path. The policy also decides which types may open it, and the supervisor's type is refused | `include/secpol_attach.h:51`, `plant/lineplant.c:719`, [run](docs/evidence/secpol-resmgr-2026-12-14.txt), [F31](FACTS.md#qnx-features-used) |
| `secpol_posix_spawnattr_settypeid()` | Locks the runtime into its policy type at launch: linesup assigns `plc_main_t` before the spawned process starts | `include/runas.h:70-79` |
| `posix_spawnattr_setcred()` | Drops root at launch: sets the spawned runtime's user credentials to `plc` | `include/runas.h:62`, [F25](FACTS.md#qnx-features-used) |
| `procmgr_ability()` | Grants the non-root runtime priorities 1 to 99 and memory locking (pinning RAM in place), while a test process asking for I/O privileges is refused | `include/runas.h:47`, `qnx/tools/privcheck.c:101`, [F26](FACTS.md#qnx-features-used) |
| `resmgr_attach()` | Restricts `/dev/plc` to root and the `plc` group (read-write) when lineplant binds the device path, on the stock image | `plant/lineplant.c:720` |

Latcho runs other people's programs too: 10 of 10 OpenPLC projects published on GitHub ran on QNX with every checked output right at every scan ([F23](FACTS.md#the-port)). The full table, with every number's range, is in [docs/how-it-works.md](docs/how-it-works.md#qnx-features-used-in-full).

## OpenPLC's own tests on QNX

- **Host tests: 25 of 25 pass** on the QNX target, built as upstream's scripts build them, after two small patches the tests found ([F12](FACTS.md#the-port)).
- **Modbus tests: 69 of 73 pass.** The 4 failures are the same 2 tests in two copies of the plugin's test suite, and they fail the same way on upstream's own development branch ([pull request 227](https://github.com/Autonomy-Logic/openplc-runtime/pull/227), [F27, F27a](FACTS.md#the-port)).
- **Not run:** the Unity/CMock tests need Ceedling, which is not in upstream's tree or on the build machine. The other Python suites don't apply, because the port leaves out OpenPLC's web stack. The host build-script checks and the sanitizer build weren't run either ([F12](FACTS.md#the-port), [log](docs/evidence/upstream-tests.txt)).

## What you see

![Conveyor 1 on the 3D plant floor, replaying a run recorded on QNX 8.0: the runtime is terminated, the line reads Controller stopped and Outputs off, then it waits until Start is pressed and the belt runs again](docs/floor-stop.gif)

The 39 s captioned floor film, with the other machines and the controller: [docs/floor-captioned.mp4](docs/floor-captioned.mp4).

### Stop the line and time it

![Conveyor 1 in 3D, stopped. A red panel says Outputs off: motor off and gate closed 0.151 ms after terminate, one of the 205 measured runs](docs/img/line-stopped.webp)

Press Terminate the runtime and the motor and gate go off. Each press shows one of the 205 measured times. The page replays recordings from the QNX virtual machine in your browser.

### The operator screen

![The line's operator screen, live from the QNX target. The encoder rung has just diverted box 5 on target, after the timer rung missed box 4 by 75 mm](docs/img/hmi-live.webp)

When the belt slows, the timer rung opens the gate 74 to 75 mm early and misses the box ([F1](FACTS.md#the-line)). Swapping the encoder rung into the same running process opens the gate within 2 mm and diverts the box into the bin ([F2, F5](FACTS.md#the-line)).

### Every termination, timed

![205 measured terminations stacked on a 10 ms ruler. Median 0.151 ms, slowest 4.09 ms, all inside one 10 ms scan](docs/img/termination-times.webp)

Every recorded termination counts. The slow ones came when the laptop under the virtual machine was busy ([Timing on QEMU](FACTS.md#timing-on-qemu)).

`qnx/demo-sim.sh` runs and checks the demo in four steps ([beat by beat](docs/how-it-works.md#the-demo-beat-by-beat)):

1. The timer rung misses a box when the belt slows.
2. One command swaps in the encoder rung inside the same process, and the next box is diverted.
3. The runtime is terminated, so lineplant turns the outputs off and stops the belt.
4. The supervisor restarts the runtime, and the belt waits until a person presses Start.

## Try it

You need a Linux x86_64 computer with KVM (Linux virtualisation) and a free QNX Everywhere licence. Setting it up takes about an hour. The full steps, including the QEMU image, are in [docs/run.md](docs/run.md).

```bash
source ~/qnx800/qnxsdp-env.sh
scripts/fetch-upstream.sh     # OpenPLC at the pinned commit, with patches/
make -C qnx                   # x86_64 and aarch64le
KEEP=1 qnx/demo-sim.sh        # the four steps, ends with ALL BEATS PASS
```

The operator screen is then at `http://<target-ip>:8080/`. For the Raspberry Pi 5 bench rig, see [docs/raspberry-pi.md](docs/raspberry-pi.md).

## Known limits

The main limits to know up front. Every timing in this README is from a simulated line, on the test setup.

- **The conveyor is simulated**, in a QNX 8.0 virtual machine on a laptop.
- **The Raspberry Pi 5 bench build hasn't run on a Pi yet.** It has run only on the virtual machine.
- **OpenPLC's web server and upload page aren't ported.** Programs are compiled on the host and loaded with `qnx/load-program.sh`.
- **The timings move with the laptop's load** ([Timing on QEMU](FACTS.md#timing-on-qemu)).
- **"Safe" is a software latch, not a certified safety function.** On a real machine the emergency stop stays in hardware.

<details>
<summary>All known limits</summary>

- On the Pi 5 bench rig the motor light, the gate servo and two break-beams are real. The belt, encoder and boxes stay simulated. The bench backend has run only against a stand-in for QNX's `rpi_gpio` (`qnx/tools/fake_rpi_gpio.c`), and guesses about `rpi_gpio` are marked `[unverified]` in `plant/pi_io.c`.
- On the bench, "gate closed" means the closed pulse was sent. The servo has no position feedback.
- The 0.15 ms median is the time until lineplant sets a flag that keeps the motor and gate off. The simulated belt stops at the next 1 ms tick. Nothing certifies it ([what "safe" means here](FACTS.md#what-safe-means-here)).
- With the laptop quiet: 0.099 to 0.155 ms over 15 terminations. With every laptop core busy and the VM idle: up to 3.61 ms. Every recorded termination is in the range, and the Pi's numbers will replace these ([Timing on QEMU](FACTS.md#timing-on-qemu)).
- lineplant and the supervisor still run as root, to attach `/dev/plc` and to start the runtime as another user. The runtime and the screen's server run as their own users ([F25, F26](FACTS.md#qnx-features-used)).
- A dead runtime's close is served at the dying sender's priority, 10, not at the FIFO 49 of lineplant's `/dev/plc` thread. The load tests ran at 9, and work above 10 is untested ([F28](FACTS.md#qnx-features-used)).
- `QNX_IO_DEVCTL=0` (shared memory again) and `QNX_SAFE_ON_CLOSE=0` (the supervisor alone makes the outputs safe, a median 0.68 ms, [F3a](FACTS.md#the-line)) turn the new paths off. `qnx/demo-sim.sh` passes either way.
- Until 2026-12-09 the encoder rung tracked one box at a time. Now every box 45 mm or more behind the one ahead is diverted. The timer rung still tracks one box, as drawn ([F24](FACTS.md#the-line)).
- A program change pauses the scan for about 0.6 s. The outputs hold and the belt keeps moving, so a box reaching the arrival beam then is missed. The change runs at priority 10, untested against load at 10 or above ([F6](FACTS.md#the-line), [F11](FACTS.md#real-time)).
- One demo run in an earlier close-path set failed a check: the belt was held, but the supervisor's state read `RESTARTING`. Both causes were fixed and the set passed 7 of 7 ([runs that failed](FACTS.md#runs-that-failed)).
- Without its web server the runtime logs a harmless `Log socket connection failed` each second. OpenPLC's Python plugins do run. Modbus has been read from, not written to. There's no EtherCAT.
- Every timing here is this project's own, on the test setup. None is a comparison with another operating system.

</details>

## Upstream contributions

Sent upstream: 3 OpenPLC pull requests ([288](https://github.com/Autonomy-Logic/openplc-runtime/pull/288), [290](https://github.com/Autonomy-Logic/openplc-runtime/pull/290), [293](https://github.com/Autonomy-Logic/openplc-runtime/pull/293)), 2 OpenPLC issues ([286](https://github.com/Autonomy-Logic/openplc-runtime/issues/286), [287](https://github.com/Autonomy-Logic/openplc-runtime/issues/287)) and 1 QNX ports build-recipe pull request ([build-files 357](https://github.com/qnx-ports/build-files/pull/357)). Two of the pull requests, 290 and 293, answer issues 286 and 287, where the OpenPLC project invited fixes. All open as of 15 Dec 2026. All five patches this port applies to OpenPLC are in those pull requests ([UPSTREAM.md](UPSTREAM.md), [F14](FACTS.md#the-port)).

## Licence

GPL-3.0-only, the same as OpenPLC Runtime. The STruC++ runtime headers used by the program modules carry their runtime exception. The 3D view uses three.js 0.187.0, vendored unchanged in `hmi/vendor/three/` under its MIT licence. The site's 3D floor also bundles React and the react-three libraries, listed with their MIT licences in [site/plant/THIRD-PARTY-LICENSES.txt](site/plant/THIRD-PARTY-LICENSES.txt).
