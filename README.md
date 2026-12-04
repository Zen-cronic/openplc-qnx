# OpenPLC Runtime v4 on QNX 8.0, running a conveyor

**OpenPLC's 25 host tests pass on QNX 8.0. Terminate the runtime and a QNX resource manager latches the conveyor's outputs off a median 0.12 ms later (0.096 to 3.61 ms over 56 terminations; the three over 0.25 ms came with every core of the laptop under the VM busy); the simulated belt stops at the plant's next 1 ms tick. With every CPU of the VM busy for 10 minutes, 0 of 60,347 scans ran late (none started more than 1.5 times the 10 ms period after the one before).**

All of it is on a simulated conveyor in a QNX 8.0 virtual machine today; the Raspberry Pi 5 and the real belt come next. Every number links to how it was measured in [FACTS.md](FACTS.md).

![The line's operator screen, live from the QNX target: the encoder rung has just diverted a box on target, after the timer rung missed one by 75 mm](docs/hmi-live.png)

Demo video: [VIDEO LINK]

## For judges

| QNX feature | What it does in this port | Where | Our number (simulated line, QEMU) |
|---|---|---|---|
| `io_close_ocb` in a resource manager | lineplant owns the outputs. When the runtime's connection to `/dev/plc` closes, for any reason including `kill -9`, lineplant latches them off itself: it sets the safe latch and clears the motor and gate values, and its 1 ms tick keeps them off. No other process has to notice the death first. With `plant = pi` the same handler writes motor off and gate home to the Pi's pins before it returns (not run on the Pi yet) | `plant/lineplant.c:376-404`, `plant/lineplant.c:364-371` | safe latch set a median 0.122 ms after the runtime was terminated, 0.096 to 3.610 ms; the simulated belt stopped at the next 1 ms tick, 0.163 to 4.896 ms after termination (median 0.837 ms). 56 terminations on QEMU; with the laptop host quiet, 0.099 to 0.155 ms over 15 ([F3, F3b](FACTS.md#the-line), [timing on QEMU](FACTS.md#timing-on-qemu), [F22](FACTS.md#qnx-features-used)) |
| `devctl()` | The OpenPLC runtime's I/O plugin sends two messages per scan: inputs in, outputs out. It never maps the line's shared memory. Only the connection that claimed the outputs may set them | `qnx/plugins/conveyor_plugin.c:159-215`, `plant/lineplant.c:407-442` | 2 messages per 10 ms scan; demo-sim checks the runtime has no mapping of the block ([F21](FACTS.md#qnx-features-used)) |
| Process isolation, `waitpid()` | The runtime, the plant, the supervisor and the operator screen are separate processes. The supervisor wakes from `waitpid()` as the second line: it latches the outputs off if lineplant hasn't, restarts the runtime and holds the belt until Start | `supervisor/linesup.c:210`, `include/line.h:214` | safe latch a median 0.681 ms after the runtime was terminated, with the close path switched off or no `/dev/plc` owner, 0.517 to 3.410 ms over 12 terminations on the current build ([F3a](FACTS.md#the-line)) |
| SCHED_FIFO priorities, `posix_spawnattr` | The supervisor starts the runtime at FIFO 20; OpenPLC puts its scan task at FIFO 48 and its dispatcher at 98; lineplant answers `/dev/plc` at 49 | `supervisor/linesup.c:181-193` | 10 min with every CPU busy: 0 late scans of 60,347 (late: started more than 1.5 times the period after the one before, as the operator screen counts it); scan period 9.66 to 10.38 ms. With no load: 0 late of 60,236, period 7.67 to 12.38 ms ([F10, F10a](FACTS.md#real-time)) |
| Resource manager (`resmgr_attach`, `iofunc_*`) | `/dev/plc` is also the line's I/O as text. `cat /dev/plc` prints beams, encoder, motor, gate, PLC state and the outputs' owner in plain words; `echo box > /dev/plc` places a box | `plant/lineplant.c:636-648` | answers while the line runs |
| Timer pulses (`timer_create`, `MsgReceivePulse`) | The conveyor ticks every 1 ms at FIFO 60. The supervisor's watchdog checks the scan every 5 ms at FIFO 50 | `plant/lineplant.c:321-332`, `supervisor/linesup.c:64-74` | the watchdog stops a scan that has not reported for 50 ms |
| `qcc`/`q++`, qnx-ports layout | Upstream is fetched at a pinned commit and patched, then built for x86_64 and aarch64le with the qnx-ports `common.mk` layout | `qnx/common.mk`, `patches/` | 0 warnings; OpenPLC's host tests on QNX: 25 of 25, which are 9 core runtime tests, the HMI plugin's test and 15 cases of its bad-manifest test ([F12](FACTS.md#the-port)) |

Upstream: a pull request and two issues to OpenPLC ([PR 288](https://github.com/Autonomy-Logic/openplc-runtime/pull/288), [286](https://github.com/Autonomy-Logic/openplc-runtime/issues/286), [287](https://github.com/Autonomy-Logic/openplc-runtime/issues/287)) and a build recipe for QNX's open-source ports ([build-files PR 357](https://github.com/qnx-ports/build-files/pull/357)). A maintainer replied to both issues on 2026-12-03; the pull request and build-files PR 357 are open (checked 2026-12-04). Three of the five patches went upstream, 0001 as the pull request and 0002 and 0003 as issue 287; 0004 and 0005 are drafted and not sent yet ([UPSTREAM.md](UPSTREAM.md)).

## Who it's for

A controls integrator who builds small sorting and packaging lines, and wants the open-source PLC runtime on a real-time OS without giving up the OpenPLC Editor. Also a college PLC lab that teaches ladder logic and wants students to see what the operating system does underneath it.

The line follows the usual machine rule against unexpected start-up (the idea behind ISO 14118): when the runtime dies, the outputs go off, the supervisor restarts the runtime, and **the belt stays stopped until a person presses Start**. It never starts by itself after a fault.

## What you see in the demo

1. The timer rung (`gate_time`): when a box breaks the arrival beam, wait 1.5 s, then open the gate. That works at full speed. When the belt slows under load, the timer doesn't know, the gate opens 74-75 mm early and the box goes past.
2. One command swaps in the encoder rung (`gate_position`): open the gate when the encoder says the belt has moved 300 mm. It loads into the same `plc_main` process. The outputs hold their last values for the 0.6 s the scan is paused, so the belt keeps moving. The next box is diverted within 2 mm of the gate.
3. Terminate the runtime with `kill -9`, so it gets no chance to clean up. QNX closes its connection to `/dev/plc`, and lineplant latches the outputs off, a median 0.12 ms later: motor off, gate home. The simulated belt stops at the plant's next 1 ms tick. The supervisor sees the death a moment later.
4. The supervisor restarts the runtime. The belt waits until Start is pressed, then sorts again.

`qnx/demo-sim.sh` runs all four and checks each one from outside, through the HMI backend. `qnx/close-path-set.sh` runs it five times, then ten terminations with every CPU busy, then once with the close path switched off and once with no `/dev/plc` owner; all seven runs end `ALL BEATS PASS`: [docs/evidence/close-path-2026-12-04.txt](docs/evidence/close-path-2026-12-04.txt). The same set again with the laptop host quiet and with every host core busy, 7 of 7 each: [docs/evidence/close-path-set-host-quiet-2026-12-04.txt](docs/evidence/close-path-set-host-quiet-2026-12-04.txt), [docs/evidence/close-path-set-host-busy-2026-12-04.txt](docs/evidence/close-path-set-host-busy-2026-12-04.txt). The older [docs/evidence/demo-sim-5-runs.txt](docs/evidence/demo-sim-5-runs.txt) is from before the close path existed, so its times from termination to the safe latch (0.57 to 0.96 ms) are the supervisor's path ([F3a](FACTS.md#the-line)).

## Words used here

- **PLC** (programmable logic controller): the computer that runs a machine. It reads sensors, runs its program, sets outputs like motors and valves, and repeats.
- **Ladder logic**: the drawing language most PLC programs are written in. It looks like an electrical diagram: contacts on the left, outputs on the right.
- **Rung**: one line of a ladder program, one rule. "When the beam is blocked, wait 1.5 s, then open the gate" is one rung.
- **Scan**: one pass of the program: read inputs, run every rung, write outputs. Here it repeats every 10 ms.
- **OpenPLC**: an open-source PLC. The Editor draws the program on your computer; the runtime runs it on the controller.
- **QNX**: a real-time operating system. Its microkernel runs drivers and services as separate processes.

## Run it yourself

You need a Linux x86_64 host with KVM, QEMU and libvirt (for the `virbr0` network bridge the VM joins). I use Ubuntu 24.04. Allow about an hour the first time.

1. **QNX SDP 8.0.** Get a free QNX Everywhere licence at https://www.qnx.com/products/everywhere/, install QNX Software Center, and install SDP 8.0 (8.0.5 or later; I used 8.0.6) into `~/qnx800`. Elsewhere is fine; set `QNX_SDP`.
2. **A QEMU target.** In an empty folder outside this repo:
   ```bash
   source ~/qnx800/qnxsdp-env.sh
   mkqnximage --type=qemu --arch=x86_64 --ssh-ident=$HOME/.ssh/id_ed25519.pub --build
   mkqnximage --run          # then find its address with: ip neigh show dev virbr0
   ```
   The image has a `/data` partition, which is where the line lives (`/data/plc`).
3. **Tell the scripts where things are.** Copy `qnx/local.env.example` to `qnx/local.env` and set `QNX_TARGET_IP`. If you keep the VM's host key in its own file (it changes when you rebuild the image), set `QNX_KNOWN_HOSTS` too. Every setting and its default is listed in `qnx/env.sh`.
4. **Build.** Host tools needed: `git`, `make`, `ssh`, `curl`, `jq`.
   ```bash
   source ~/qnx800/qnxsdp-env.sh
   scripts/fetch-upstream.sh     # clones OpenPLC at the pinned commit into build/src and applies patches/
   make -C qnx                   # x86_64 and aarch64le; writes nothing into the SDP
   ```
5. **Run the demo.**
   ```bash
   KEEP=1 qnx/demo-sim.sh        # copies the build to the target, runs the four beats, leaves the line running
   ```
   It ends with `ALL BEATS PASS`. The operator screen is then at `http://<target-ip>:8080/`.
6. **Optional, to change a rung.** Install the OpenPLC Editor v4.4.0 AppImage (https://github.com/Autonomy-Logic/openplc-editor/releases), extract it, and put its `open-plc-editor` on `PATH` or set `OPENPLC_EDITOR`. Then `qnx/load-program.sh gate_position` compiles the Editor project and loads it into the running line. Without the Editor, the compiled programs in `programs/` are used (`NO_BUILD=1`).
7. **Optional, the measurements.** `qnx/upstream-tests.sh run` builds and runs OpenPLC's host tests on the target. `qnx/close-path-set.sh` reruns the termination evidence (about 3 minutes); `qnx/close-path-ab.sh` terminates the runtime once with the close path on and once with it off, and prints the two times in two lines. `qnx/scan-under-load.sh` measures the scan with every CPU busy and without (20 minutes). `scripts/check-facts.sh` checks that every file:line in FACTS.md and this README still points at the code it describes.

## On the Raspberry Pi 5

The same build drives the real belt when `config/line.conf` says `plant = pi` (or `PLANT=pi` in lineplant's environment). Then lineplant stops simulating and talks to the Pi's pins through QNX's GPIO resource manager, `rpi_gpio`, which the QNX Pi 5 quick start image runs at `/dev/gpio`. Nothing else changes: the runtime, its plugin, the supervisor and the screen see the same `/dev/plc`. Only the aarch64le build has this backend, and **none of it has run on a Pi yet**.

| | How lineplant does it |
|---|---|
| Encoder | Channel A only. `rpi_gpio` sends a QNX pulse on each rising edge, and a thread at FIFO 62 counts them |
| Break-beams | Inputs with the internal pull-up; a pulse on each edge latches the encoder count at that moment, and a 10 ms read of the levels backs it up. On the Pi a box is real: it is tracked from the moment it blocks the arrival beam, and `echo box > /dev/plc` is refused |
| Belt motor | DRV8871: IN1 takes `rpi_gpio`'s PWM (duty = speed), IN2 stays low. `motor_drive = onoff` if PWM is refused on that pin |
| Gate servo | 50 Hz PWM from `rpi_gpio` (the Pi 5's RP1 chip has hardware PWM on GPIO 18 and 19). If `rpi_gpio` refuses it, `servo_drive = pulse` and a lineplant thread times the pulses itself on a timer pulse |
| Runtime terminated | When the runtime's `/dev/plc` connection closes, the close handler latches safe, then writes IN1 and IN2 low and the servo's home pulse width itself, before it returns (`plant/lineplant.c:364-371`, `plant/pi_io.c:315-325`). SIGTERM does the same. `linekill` prints when the pins were written |

The messages are the ones in QNX's own header, `sys/rpi_gpio.h` from [qnx/Raspberry-Pi-Hardware-Component-Samples](https://github.com/qnx/Raspberry-Pi-Hardware-Component-Samples) (`common/system/gpio/`), used the way QNX's client library and samples there use them. `scripts/fetch-upstream.sh` fetches that folder at a pinned commit; it is not in this repo. A few things the header does not say are marked `[unverified]` in `plant/pi_io.c`, and `qnx/pi-check.sh` checks each on the first boot.

### Wiring

BCM GPIO numbers, as in `config/line.conf`; the header pin is the physical pin on the 40-pin header. The Pi's GPIO is 3.3 V only: nothing at 5 V or 12 V may touch a GPIO pin. Every ground is shared: the Pi, the 12 V supply, the DRV8871 and the servo supply.

| Part | Wire | Pi 5 header pin | GPIO | `line.conf` |
|---|---|---|---|---|
| Encoder (on the gearmotor) | power (blue on this motor family) | 1 (3.3 V, not 5 V) | | |
| | ground (black) | 9 | | |
| | channel A (yellow or green) | 11 | 17 | `pin_encoder_a` |
| | channel B | 13 (optional) | 27 | not read yet: A only keeps the edge rate down |
| Arrival break-beam | receiver signal | 15 | 22 | `pin_arrival` |
| Gate break-beam (at the gate's divert point) | receiver signal | 16 | 23 | `pin_gate_beam` |
| Both break-beams | emitter and receiver power, ground | 17 (3.3 V), 20 and 25 | | `beam_blocked_level` (pi-check shows it) |
| DRV8871 | IN1 | 35 | 19 | `pin_motor_pwm` |
| | IN2 | 37 | 26 | `pin_motor_dir` |
| | logic ground | 39 | | |
| | motor supply and motor | 12 V supply in, motor red and white out | | never on the Pi |
| MG90S gate servo | signal (orange) | 12 | 18 | `pin_servo` |
| | power (red), ground (brown) | a separate 5 V supply (the Pi's pin 2 or 4 will do for a light test), ground shared with the Pi | | |

GPIO 18 and 19 are the two hardware-PWM pins away from the serial console (GPIO 14 and 15), UART4 (12 and 13), I2C (2 and 3) and SPI (7 to 11).

### Bring-up

1. **Flash the QNX quick start image for the Pi 5** (`com.qnx.qnx800.quickstart.rpi5` in QNX Software Center) onto the card and boot. It answers as `qnxpi.local`; its user is `qnxuser`.
2. **SSH as root.** The line needs root: lineplant attaches `/dev/plc`. Log in as `qnxuser`, become root (`su`), and add your public key to root's `.ssh/authorized_keys` (folder mode 700, file 600). Then set `QNX_PI_USER=root` in `qnx/local.env`; the Pi's other settings and their defaults are in `qnx/local.env.example`. Not checked on the image yet: the root password, and whether its SSH server lets root in. The scripts keep the Pi's host key in `~/.ssh/known_hosts_qnxpi`.
3. **Wire it** as in the table, and **check the wiring:** `qnx/pi-check.sh`. It asks before anything moves and says PASS or FAIL for: `rpi_gpio` present, an output toggling, both beams reading, encoder edges while you turn the roller by hand, the servo sweeping, and, with the line running, the belt stopping when the runtime is terminated. It ends with any `line.conf` changes it suggests.
4. **Deploy:** `QNX_BOARD=pi qnx/deploy.sh`. It builds for aarch64le and writes `plant = pi` into the Pi's copy of `line.conf`; the repo's copy stays `sim`. The line lives in `/data/plc` (`QNX_PI_DIR`; not checked on the image yet).
5. **Measure the belt:** `qnx/calibrate.sh`. Counts per roller turn, mm per count and belt speed, the servo's end points, the gate's swing time, arrival beam to gate, the infeed and the belt's end. It writes each into `config/line.conf`, then offers to regenerate the two rung programs from it and redeploy. The swing time is typed in by hand, from a phone's slow-motion video of the paddle (the script swings it on request): the gate arm sits above both beams, so a normal run never breaks the gate beam with the paddle, and the beam cannot time the swing either.
6. **Run it:** `QNX_BOARD=pi qnx/line-up.sh start gate_time`, put boxes on the belt by hand, and watch `http://qnxpi.local:8080/`. `qnx/line-up.sh stop` leaves the pins safe.
7. **Run the demo on the belt:** `QNX_BOARD=pi qnx/demo-pi.sh`. The same four beats and checks as `qnx/demo-sim.sh`, but the Pi refuses `box`, so the script asks you to put each box on the belt and waits for the arrival beam to see it, and asks you to press Start after the restart. Each beat prints PASS or FAIL with its numbers, from `/api/state` and the `/api/events` stream: the timer rung's miss and where the gate opened, the program change in the same process with the belt moving, the termination with how fast the close path made the outputs safe and when the pins were written, and the restart held until Start. It refuses `QNX_BOARD=vm`; `DRY=1 QNX_BOARD=vm qnx/demo-pi.sh` rehearses it on the VM's simulated line, where it places the boxes itself (`HAND=1` asks for them anyway).

`build/bin/gpiotool` (aarch64le only) sets, reads, counts and sweeps single pins through `rpi_gpio` without lineplant, for when something does not move and you need to know whether it is the wiring.

## What runs where

| Process | What it does |
|---|---|
| `plc_main` | The OpenPLC runtime core, unmodified apart from `patches/`, built with `qcc`/`q++`. Loads the program module, scans it every 10 ms, takes STOP/START on its control socket. |
| `libconveyor_plugin.so` | OpenPLC native plugin: claims the outputs on `/dev/plc`, then each scan fetches the beams, run switch and encoder with one `devctl()` and sends the motor and gate back with another. |
| `lineplant` | The conveyor's I/O owner, and in simulation its physics. Serves `/dev/plc`. Switches the outputs off when the runtime's connection closes. Holds them at their last values during a program change. With `plant = pi` it drives the Pi 5's pins through `rpi_gpio` instead of simulating. |
| `linesup` | Supervisor: starts the runtime at a stated priority; if it dies or its scan stalls, makes sure motor and gate are off, restarts it and holds the outputs until Start. |
| `hmi-server` | Serves the operator screen in `hmi/` and the line state as JSON and Server-Sent Events ([hmi/CONTRACT.md](hmi/CONTRACT.md)). |

## The ladder programs

| Program | Rung | I/O |
|---|---|---|
| `gate_time` | On the arrival edge, a 1.5 s `TON` timer (300 mm at 200 mm/s) opens the gate for 200 ms. | `%IX0.0` arrival beam, `%IX0.1` gate beam, `%IX0.2` run switch, `%ID0` encoder, `%QX0.0` motor, `%QX0.1` gate |
| `gate_position` | On the arrival edge, store `encoder + 3000` (300 mm); open the gate when the encoder reaches it. | same |

The Editor projects are in `editor-projects/`; `programs/` holds what the Editor's compiler generated from them. `editor-projects/ldgen.py` takes the 1.5 s, the 3000 counts and the 200 ms from `config/line.conf`, so after `qnx/calibrate.sh` has measured the belt the rungs are regenerated from the real numbers.

This repo is a port, not a copy: it pins [OpenPLC Runtime v4](https://github.com/Autonomy-Logic/openplc-runtime) at `v4.4.0` (`4bae930`), fetches it at build time and applies five small patches. [UPSTREAM.md](UPSTREAM.md) has the pins, the patches and their upstream PR and issues.

## Layout

```
scripts/       fetch-upstream.sh and the upstream pins, check-facts.sh
patches/       the patch series applied to openplc-runtime
qnx/           QNX build (Makefile, common.mk, nto-x86_64-o, nto-aarch64-le), the plugins, tools,
               env.sh, deploy, demo (sim and Pi), line-up, pi-check, calibrate, runtime-check,
               upstream-test and measurement scripts, tools/gpiotool.c
include/       line.h, the shared block (plant, supervisor, HMI server); plcdev.h, the /dev/plc devctl messages
plant/         lineplant (/dev/plc: the simulated conveyor, or the Pi 5's pins in pi_io.c)
supervisor/    linesup, linekill
hmi-server/    the HMI backend
hmi/           the operator screen
config/        line.conf: every number of the line in one place
editor-projects/, programs/   the ladder programs, as drawn and as compiled
docs/          the screen capture and the evidence logs behind FACTS.md
```

## What we'll tell you before you find it

- **The conveyor is simulated today.** The Raspberry Pi 5 and the belt are being built. The Pi backend is written and builds, but the aarch64le build has not run on a Pi yet, and the numbers in `config/line.conf` are placeholders until the belt is measured. Where `plant/pi_io.c` relies on how `rpi_gpio` behaves beyond its header, the line says `[unverified]`.
- **On the Pi, "gate home" is a command, not a position.** The servo has no feedback: it gets the home pulse at its next 20 ms frame and then needs its swing time to get there. The encoder counts channel A only, so the line cannot tell the belt running backwards.
- **"Safe" is a software latch.** lineplant (or the supervisor, as the second line) sets a flag and clears the motor and gate values, and the plant's 1 ms tick keeps them off while it is set. The 0.12 ms median is the time to that flag; in simulation the belt stops at the next tick, under 1.2 ms after termination with the laptop host quiet and up to 4.9 ms with it overloaded. It is not a safety function and nothing certifies it; on a real machine the emergency stop stays in hardware. [FACTS.md](FACTS.md#what-safe-means-here) says exactly what it does.
- **The timings come from a virtual machine on a laptop, and the laptop's load moves them.** With the laptop quiet, the time from `kill -9` to the safe latch was 0.099 to 0.155 ms over 15 terminations. With every laptop core busy, 5 terminations with the VM idle took 0.200 to 3.610 ms, while 10 with the VM's own CPUs busy stayed at 0.120 to 0.175 ms. Every recorded termination is counted in the range, including the gallery runs made while Chrome captured the screen ([FACTS.md](FACTS.md#timing-on-qemu)). The Pi has no host under it, and its numbers will replace these.
- **The runtime still runs as root.** It no longer maps the line's shared memory and the block is mode 0600, but as root it could still open it. Running it as its own user is not done yet.
- **Two switches turn the new paths off:** `QNX_IO_DEVCTL=0` (the runtime's plugin uses shared memory again) and `QNX_SAFE_ON_CLOSE=0` (only the supervisor makes the outputs safe). `qnx/demo-sim.sh` passes all beats either way.
- **The scan pauses for about 0.6 s during a program change.** The outputs hold their last values, so the belt keeps moving, but a box that reaches the arrival beam in that window is seen by neither program.
- **A program change runs at QNX's ordinary priority, 10.** With every CPU busy at 9 it still takes about 0.6 s in the same process, and a terminated runtime is back and scanning 1.7 s later (simulated line, QEMU; [F11](FACTS.md#real-time)). A load at 10 or above would compete with it; I have not tested that. The scan and the path from termination to safe outputs run far above it.
- **OpenPLC's own tests: the 25 host tests pass on QNX, after two more small patches the tests turned up (0004, 0005).** The 25 are 9 core runtime tests, the HMI plugin's test and 15 cases of its bad-manifest test. The Unity/CMock unit tests in `tests/*.c` are not run: they need Ceedling, which is not in upstream's tree, and I have not installed it. The Python and web tests don't apply, because the web stack isn't ported.
- **One demo run in the first close-path set failed a check.** Run 3 of five in [docs/evidence/close-path.txt](docs/evidence/close-path.txt) (2026-12-03) logs `FAIL  runtime restarted, outputs held until Start` and `SOME BEATS FAILED`. The belt was held and the outputs were latched safe (`belt.running: false`); what failed was the supervisor's state, `RESTARTING` instead of `SAFE_STATE`. Two causes, both fixed. The supervisor's 5 ms watchdog had ticked in the half millisecond between lineplant's close and the supervisor's own `waitpid()`, and the flag it set then was not cleared at the restart, so the state stayed `RESTARTING` until Start (`linesup` now clears it at every restart). And the check read the state once, right after the restarted runtime said RUNNING; it now waits up to 10 s for the held state. The whole set was run again on 2026-12-04 with both fixes, 7 of 7 runs passing: [docs/evidence/close-path-2026-12-04.txt](docs/evidence/close-path-2026-12-04.txt) ([FACTS.md](FACTS.md#runs-that-failed)).
- **The rungs were not drawn by hand in the Editor's window yet.** The projects were written by `editor-projects/ldgen.py` in the Editor's file format and compiled by the Editor's own CLI.
- **The OpenPLC web server and its Python plugins don't run on QNX,** and there is no fieldbus (Modbus, EtherCAT) on this line. Programs are compiled on the host and copied over, and START/STOP go through `plcctl`. Each project declares a placeholder Modbus device so the Editor accepts its I/O; it is never started.
- The runtime logs `Log socket connection failed` once a second, because the web server's log listener isn't there. It is harmless.
- Every timing here is this project's own, on my setup. None is a comparison with another operating system.

## How this was built

I built this with Claude Code, an AI coding agent, doing most of the typing: the port's build files and patches, the plant, the supervisor, the scripts, and the measurements. Every claim had to survive a run on the QNX target, and the numbers in FACTS.md come from commands you can run again. The OpenPLC runtime itself is upstream's code; this repo only adds five small patches to it. The operator screen was designed and built the same way, from screenshots of the running line.

## Licence

GPL-3.0-only, the same as OpenPLC Runtime. The STruC++ runtime headers used by the program modules carry their runtime exception.
