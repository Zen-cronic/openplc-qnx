# Latcho, the OpenPLC runtime on QNX 8.0

I ported the OpenPLC runtime, the open-source PLC software, to QNX 8.0 and run a sorting conveyor with it. A PLC (programmable logic controller) is the computer that runs a machine. Terminate the runtime and the simulated conveyor's motor and gate go off a median **0.15 ms** later. The belt then stays stopped until a person presses Start, so a crashed runtime doesn't leave the motor running or start it again on its own.

![Conveyor 1 on the 3D plant floor, replaying a run recorded on QNX 8.0: the runtime is terminated, the line reads Controller stopped and Outputs safe, then it waits until Start is pressed and the belt runs again](docs/floor-stop.gif)

The 39 s captioned floor film, with the other machines and the controller: [docs/floor-captioned.mp4](docs/floor-captioned.mp4). The floor is a replay in the browser, not a live QNX machine.

- **The number.** Over 205 terminations of the runtime with `kill -9`, the outputs went off a median 0.15 ms later, 0.096 to 4.09 ms. That is inside one 10 ms scan, the loop the PLC program runs in ([F3](FACTS.md#the-line)). The slow ones came when the laptop running the virtual machine was busy, or when the VM's CPUs sat idle, and were slow to wake, just before the termination ([Timing on QEMU](FACTS.md#timing-on-qemu)).
- **Why QNX.** The outputs belong to their own process, a QNX resource manager that serves `/dev/plc`. When the runtime is terminated, even by `kill -9` with no chance to clean up, the kernel closes its connection to `/dev/plc`, and that process turns the outputs off itself. No other process has to notice first. When only the supervisor (the process that restarts the runtime) turns them off, the median is 0.68 ms ([F3a](FACTS.md#the-line)). A runtime that hangs keeps its connection open, so that path doesn't fire. The supervisor's watchdog covers it: if no scan reports for 50 ms, it stops the runtime and turns the outputs off ([`supervisor/linesup.c`](supervisor/linesup.c), `watchdog_ms` in [`config/line.conf`](config/line.conf)). I haven't timed that path.
- **Real time.** QNX serves each of the runtime's I/O messages at the sender's priority: in two kernel traces, all 318 were served at priority 98, the priority OpenPLC gives the thread that sends them ([F28](FACTS.md#qnx-features-used)). With every CPU of the VM busy for 10 minutes, 0 of 60,347 scans started late (more than 15 ms after the one before), and the time between scan starts stayed 9.66 to 10.38 ms ([F10](FACTS.md#real-time)).
- **Who it's for.** Controls integrators who build small sorting and packaging lines, and college labs that teach ladder logic. Beyond cars, QNX says it is pursuing industrial automation and robotics ([QNX, 2026-10-20](https://qnx.software/en/press-release/2026/blackberry-qnx-royalty-backlog-exceeds-1-2-billion)). For an integrator deciding whether to try it: [one page with what you get, the numbers and what isn't done](docs/integrator-datasheet.md).
- **Try it.** Watch the demo video: [VIDEO LINK]. To run it yourself you need a Linux computer with KVM and a free QNX Everywhere licence, about an hour the first time: [Run it yourself](#run-it-yourself).

Today all of it runs on a simulated conveyor in a QNX 8.0 virtual machine on my laptop. OpenPLC's own 25 host tests, for its runtime core and its operator-screen plugin, pass on QNX 8.0 ([F12](FACTS.md#the-port)). Next is a Raspberry Pi 5 bench rig with a real gate servo, a light standing in for the belt motor and two break-beams. The belt stays simulated. {PI_BENCH} Every number links to how it was measured in [FACTS.md](FACTS.md), and what is simulated or not done yet is under [What we'll tell you before you find it](#what-well-tell-you-before-you-find-it).

## Who it's for

A controls integrator who builds small sorting and packaging lines, and wants the open-source PLC runtime on a real-time OS without giving up the OpenPLC Editor. QNX already runs factory PLCs and SCADA systems ([QNX, industrial automation](https://qnx.software/en/industries/industrial-automation)); OpenPLC's runtime runs on Linux, and this port puts it on QNX. Also a college PLC lab that teaches ladder logic and wants students to see what the operating system does underneath it. In one such course, OpenPLC stations cost about $500 each, where industrial hardware and software "would have cost multiple thousands per station" ([ASEE 2023](https://peer.asee.org/44420)).

The line follows the usual machine rule against unexpected start-up (the idea behind ISO 14118): when the runtime ends, the outputs go off, the supervisor restarts the runtime, and **the belt stays stopped until a person presses Start**. OSHA's example of what that rule guards against: "A jammed conveyor system suddenly releases, crushing a worker who is trying to clear the jam" ([OSHA](https://www.osha.gov/control-hazardous-energy)). Here, in all 205 terminations the outputs were latched off within one 10 ms scan: a median 0.15 ms, against 0.68 ms when only the supervisor does it ([F3, F3a](FACTS.md#the-line)). It is the software's half of the rule, not a safety function and not certified; on a real machine the emergency stop stays in hardware. What it adds is a predictable stop: a crash ends with the outputs off and the belt waiting, never with the machine running on its last outputs or starting again by itself.

Beyond cars, QNX says it is pursuing robotics, industrial automation and other systems "in which software must support safe and reliable interaction with the physical environment" ([QNX, 2026-10-20](https://qnx.software/en/press-release/2026/blackberry-qnx-royalty-backlog-exceeds-1-2-billion)). A PLC on a factory line is one of those. It has to keep its scan timing when the controller is busy, and stop predictably when its own software fails. Those are the two things this port measures: with every CPU busy, 0 of 60,347 scans started late ([F10](FACTS.md#real-time)), and the outputs go off a median 0.15 ms after the runtime is terminated ([F3](FACTS.md#the-line)). All of it is on a simulated line, and none of it is endorsed by QNX.

![The line's operator screen, live from the QNX target: the encoder rung has just diverted a box on target, after the timer rung missed one by 75 mm](docs/hmi-live.png)

## For judges

| QNX feature | What it does in this port | Where | Our number (simulated line, QEMU) |
|---|---|---|---|
| `io_close_ocb` in a resource manager | lineplant owns the outputs. When the runtime's connection to `/dev/plc` closes, for any reason including `kill -9`, lineplant latches them off itself: it sets the safe latch and clears the motor and gate values, and its 1 ms tick keeps them off. No other process has to notice first. On the Pi bench rig (`plant = bench`) the same handler writes the motor light off and the servo's closed pulse on the Pi's pins before it returns (not run on the Pi yet) | `plant/lineplant.c:427-455`, `plant/lineplant.c:415-422` | safe latch set a median 0.151 ms after the runtime was terminated, 0.096 to 4.091 ms; the simulated belt stopped at the next 1 ms tick, 0.163 to 5.514 ms after termination (median 0.945 ms). 205 terminations on QEMU (149 for the belt); with the laptop host quiet, 0.099 to 0.155 ms over 15 ([F3, F3b](FACTS.md#the-line), [timing on QEMU](FACTS.md#timing-on-qemu), [F22](FACTS.md#qnx-features-used)) |
| `devctl()` | The OpenPLC runtime's I/O plugin sends two messages per scan: inputs in, outputs out. It never maps the line's shared memory. Only the connection that claimed the outputs may set them | `qnx/plugins/conveyor_plugin.c:159-215`, `plant/lineplant.c:458-493` | 2 messages per 10 ms scan; demo-sim checks the runtime has no mapping of the block ([F21](FACTS.md#qnx-features-used)) |
| Resource manager (`resmgr_attach`, `iofunc_*`) | `/dev/plc` is also the line's I/O as text. `cat /dev/plc` prints beams, encoder, motor, gate, PLC state and the outputs' owner in plain words; `echo box > /dev/plc` places a box | `plant/lineplant.c:695-720` | answers while the line runs |
| Real-time priorities and priority inheritance | The supervisor starts the runtime at FIFO 20. OpenPLC runs the program at FIFO 48 and its dispatcher at 98, and the dispatcher sends the two I/O messages per scan. QNX runs the thread that receives a message at the sender's priority, so lineplant serves that I/O at 98 without being told to. The kernel trace shows it: 318 of 318 of the runtime's I/O messages served at 98 | `supervisor/linesup.c:237-251`, `plant/lineplant.c:734` | 10 min with every CPU busy: 0 late scans of 60,347 (late: started more than 1.5 times the period after the one before, as the operator screen counts it); scan period 9.66 to 10.38 ms. With no load: 0 late of 60,236, period 7.67 to 12.38 ms ([F10, F10a](FACTS.md#real-time), [F28](FACTS.md#qnx-features-used)) |
| Microkernel process isolation, `waitpid()` | The runtime, the plant, the supervisor and the operator screen are separate processes. The supervisor wakes from `waitpid()` as the second line: it latches the outputs off if lineplant hasn't, restarts the runtime and holds the belt until Start | `supervisor/linesup.c:268`, `include/line.h:229` | safe latch a median 0.681 ms after the runtime was terminated, with the close path switched off or no `/dev/plc` owner, 0.517 to 3.410 ms over 12 terminations on the current build ([F3a](FACTS.md#the-line)) |
| Kernel event trace (`tracelogger`, instrumented kernel) | One termination as QNX's kernel recorded it: the runtime's threads die within 63 µs, the dying process sends lineplant the close for its `/dev/plc` connection, lineplant latches the outputs off and its next 1 ms tick stops the belt, all before the supervisor's `waitpid()` wakes | `qnx/trace/capture.sh`, `qnx/trace/timeline.py` | 2 runs: close received 165 to 175 µs after `SignalKill()`, supervisor awake at 2.0 to 2.3 ms; linekill's own latch stamps, 0.169 and 0.179 ms, fall where the trace puts the latch ([F28](FACTS.md#qnx-features-used)) |
| `procmgr_ability()`, `posix_spawnattr_setcred()` | The runtime runs as its own user, `plc`, not root. The supervisor lets it keep two abilities a plain user lacks, priorities 1 to 99 (OpenPLC's threads sit at 48, 98 and 99) and memory locking, then starts it as `plc`. `/dev/plc` is read-write for root and the `plc` group only. The screen's server drops to its own user too | `include/runas.h:42-63`, `supervisor/linesup.c:143-177`, `supervisor/linesup.c:243-244`, `plant/lineplant.c:705-719`, `hmi-server/hmi_server.c:319-328` | `pidin` shows uid 1100 at 99f, 98f and 48f; another user's `cat /dev/plc` is refused; demo-sim and the termination set pass, 7 of 7 runs ([F25](FACTS.md#qnx-features-used)) |
| `procmgr_ability()` limits, checked | `qnx/privilege-check.sh` starts a test process exactly the way the runtime is started and tries things. It gets FIFO 48, 98 and 99 and memory locking; it is refused FIFO 100, the line's shared block, registering a path, `setuid(0)`, I/O privileges and signalling the kernel | `qnx/tools/privcheck.c` | 13 of 13 as expected ([F26](FACTS.md#qnx-features-used)) |
| Security policy (`secpol`), enforced | On a second QEMU image the line runs under a QNX security policy. Each process gets its own security type, and the runtime's type, `plc_main_t`, gets just what OpenPLC was seen to use. The policy came from `secpolgenerate` while the line ran, with four hand edits. Leave `QNX_SECPOL` unset and nothing changes | `qnx/secpol/line.policy`, `include/runas.h:70-79` | demo passes every beat under the policy; the runtime is refused FIFO 100, `setuid(0)` and I/O privileges ([F29](FACTS.md#qnx-features-used)) |
| Timer pulses (`timer_create`, `MsgReceivePulse`) | The conveyor ticks every 1 ms at FIFO 60. The supervisor's watchdog checks the scan every 5 ms at FIFO 50 | `plant/lineplant.c:372-383`, `supervisor/linesup.c:73-83` | the watchdog stops a scan that has not reported for 50 ms |
| io-sock: OpenPLC's Modbus TCP server | OpenPLC's own Modbus server, its upstream Python plugin, runs inside the runtime on the SDP's Python 3.13 and serves the line's coils and beams over io-sock, QNX OS 8.0's network stack. Modbus isn't new; it now runs in the runtime on QNX | `qnx/modbus.sh`, `qnx/python/SOURCE.md` | upstream's Modbus pytest on QNX: 69 of 73; with every VM CPU busy and a client polling every 20 ms, 0 late scans in two 120 s runs ([F27](FACTS.md#the-port)) |
| `qcc`/`q++`, qnx-ports layout | Upstream is fetched at a pinned commit and patched, then built for x86_64 and aarch64le with the qnx-ports `common.mk` layout | `qnx/common.mk`, `patches/` | 0 warnings; OpenPLC's host tests on QNX: 25 of 25, which are 9 core runtime tests, the HMI plugin's test and 15 cases of its bad-manifest test ([F12](FACTS.md#the-port)) |

It also runs other people's programs: 10 OpenPLC projects published on GitHub, 7 ladder and 3 structured text, ran on QNX with every checked output right at every scan, and the check failed both copies with a fault put in ([F23](FACTS.md#the-port), [docs/third-party-programs.md](docs/third-party-programs.md)).

Upstream: three pull requests and two issues to OpenPLC ([PR 288](https://github.com/Autonomy-Logic/openplc-runtime/pull/288), [PR 293](https://github.com/Autonomy-Logic/openplc-runtime/pull/293), [PR 290](https://github.com/Autonomy-Logic/openplc-runtime/pull/290), [286](https://github.com/Autonomy-Logic/openplc-runtime/issues/286), [287](https://github.com/Autonomy-Logic/openplc-runtime/issues/287)) and a build recipe for QNX's open-source ports ([build-files PR 357](https://github.com/qnx-ports/build-files/pull/357)). The OpenPLC project replied to both issues and invited a pull request on each. All four pull requests are open and none is merged (checked 2026-12-12). All five patches are in pull requests: 0001 in PR 288, 0002 to 0005 in PR 293, which fixes issue 287. PR 290 fixes the native plugin docs and example from issue 286 ([UPSTREAM.md](UPSTREAM.md)).

Not ported yet: OpenPLC's web server and its upload page. A program gets onto the target this way instead: make it in the OpenPLC Editor, compile it on the host for QNX (`qnx/build-program.sh`), and load it into the running runtime with `qnx/load-program.sh`, which stops the runtime, swaps the program and starts it again in the same process ([F5](FACTS.md#the-line), [F16](FACTS.md#the-port)). START and STOP go through `plcctl`. OpenPLC's Python plugins do run: its Modbus TCP server is on with `MODBUS=1` ([F27](FACTS.md#the-port)). The full list of what's simulated or missing is under [What we'll tell you before you find it](#what-well-tell-you-before-you-find-it).

## What you see in the demo

1. The timer rung (`gate_time`): when a box breaks the arrival beam, wait 1.5 s, then open the gate. That works at full speed. When the belt slows under load, the timer doesn't know, the gate opens 74-75 mm early and the box goes past.
2. One command swaps in the encoder rung (`gate_position`): open the gate when the encoder says the belt has moved 300 mm. It loads into the same `plc_main` process. The outputs hold their last values for the 0.6 s the scan is paused, so the belt keeps moving. The next box is diverted within 2 mm of the gate.
3. Terminate the runtime with `kill -9`, so it gets no chance to clean up. QNX closes its connection to `/dev/plc`, and lineplant latches the outputs off, a median 0.15 ms later: motor off, gate closed. The simulated belt stops at the plant's next 1 ms tick. The supervisor sees the runtime end a moment later.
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
7. **Optional, the measurements.** `qnx/upstream-tests.sh run` builds and runs OpenPLC's host tests on the target. `qnx/close-path-set.sh` reruns the termination evidence (about 3 minutes); `qnx/close-path-ab.sh` terminates the runtime once with the close path on and once with it off, and prints the two times in two lines. `qnx/scan-under-load.sh` measures the scan with every CPU busy and without (20 minutes). `qnx/box-spacing.sh` places boxes ever closer together and prints which were diverted and how far apart they were (about 3 minutes). `scripts/check-facts.sh` checks that every file:line in FACTS.md and this README still points at the code it describes.

## On the Raspberry Pi 5

The next step is a **bench rig**: the same build on a Raspberry Pi 5 under QNX 8.0, with `plant = bench` in `config/line.conf`. The belt stays simulated, on the Pi itself. The pins are real: the Pi drives a motor light (an LED standing in for the belt motor) and the MG90S gate servo, and reads two IR break-beams that I break by hand. Nothing else changes: the runtime, its plugin, the supervisor and the screen see the same `/dev/plc`. Only the aarch64le build has this backend (the x86_64 build refuses `plant = bench` at start), and **none of it has run on a Pi yet**.

| | Real or simulated | How lineplant does it |
|---|---|---|
| Belt, its motor, the encoder, the boxes | Simulated on the Pi | Exactly as on the VM: the same 1 ms tick moves the belt and the boxes and derives the encoder count. The PLC sees the simulated beams, so the rungs act on the box the simulated belt carries |
| Motor light | Real (GPIO 19) | The motor output, on or off. Lit means the belt motor is on. On/off, not PWM, so it gives one clean edge when it goes off |
| Gate servo | Real (GPIO 18) | 50 Hz PWM from QNX's `rpi_gpio` (the Pi 5's RP1 chip has hardware PWM on GPIO 18 and 19). If `rpi_gpio` refuses it, `servo_drive = pulse` and a lineplant thread times the pulses itself on a timer pulse |
| Arrival break-beam | Real (GPIO 22) | A hand through it starts one simulated box at the arrival beam. Breaks within `beam_holdoff_ms` (300 ms) of the last one count once, so one hand pass is one box. `echo box > /dev/plc` still works as a fallback (`plant/lineplant.c:209-251`) |
| Gate break-beam | Real (GPIO 23) | Logged as an event ("Real gate beam broken (logged only)"). It does not move the simulated box |
| Runtime terminated | Real pins | When the runtime's `/dev/plc` connection closes, the close handler latches safe, then writes the motor light off and the servo's closed pulse width itself, before it returns (`plant/lineplant.c:415-422`, `plant/pi_io.c:331-341`). SIGTERM does the same. `linekill` prints when the pins were written |

`cat /dev/plc` says which plant runs and shows the real beams on their own line; `/api/state` has them as `real_beams` ([hmi/CONTRACT.md](hmi/CONTRACT.md)).

The messages are the ones in QNX's own header, `sys/rpi_gpio.h` from [qnx/Raspberry-Pi-Hardware-Component-Samples](https://github.com/qnx/Raspberry-Pi-Hardware-Component-Samples) (`common/system/gpio/`), used the way QNX's client library and samples there use them. `scripts/fetch-upstream.sh` fetches that folder at a pinned commit; it is not in this repo. A few things the header does not say are marked `[unverified]` in `plant/pi_io.c`, and `qnx/pi-check.sh` checks each on the first boot.

`plant = pi`, a physical belt with an encoder and a DRV8871 motor driver, is still in the code and in `config/line.conf`, but it is not being built and has not run.

### Bench wiring

BCM GPIO numbers, as in `config/line.conf`; the header pin is the physical pin on the 40-pin header. The Pi's GPIO is 3.3 V only: nothing at 5 V may touch a GPIO pin. Every ground is shared: the Pi, the servo's supply and the analyzer.

| Part | Wire | Pi 5 header pin | GPIO | `line.conf` |
|---|---|---|---|---|
| Motor light | GPIO 19 to a 330 Ω resistor, to the LED's long leg; the short leg to ground | 35, ground 39 | 19 | `pin_motor_pwm` |
| MG90S gate servo | signal (orange) | 12 | 18 | `pin_servo` |
| | power (red), ground (brown) | its own 5 V 2 A wall supply (5.5 × 2.1 mm plug) through a barrel-to-screw-terminal jack: + to red, − to brown, and − also to Pi ground (pin 34). **Never the Pi's 5 V pins (2 and 4)** | | |
| Arrival break-beam | receiver signal | 15 | 22 | `pin_arrival` |
| Gate break-beam | receiver signal | 16 | 23 | `pin_gate_beam` |
| Both break-beams (ECSiNG QT30CM, 5 V, NPN open-collector output) | emitter and receiver power (red), ground (black); the receiver's signal (yellow or white) goes straight to its GPIO with **no external pull-up**: the plant turns on the Pi's internal pull-up to 3.3 V. Before connecting a signal wire, power the receiver and check with a meter that the signal never reads 5 V | 2 (5 V: both pairs draw about 60 mA; the servo still never uses it), 20 and 25 | | `beam_blocked_level` (pi-check shows it) |
| Logic analyzer marker (optional) | `linekill -m` raises it just before it terminates the runtime | 18 | 24 | `pin_marker` |
| Logic analyzer ground | | 30 | | |

No encoder and no motor driver: `pin_encoder_a` and `pin_motor_dir` are not used on the bench.

### Bring-up

1. **Flash the QNX quick start image for the Pi 5** (`com.qnx.qnx800.quickstart.rpi5` in QNX Software Center) onto the card and boot. It answers as `qnxpi.local`; its user is `qnxuser`.
2. **SSH as root.** The scripts need root: lineplant attaches `/dev/plc`, and `qnx/deploy.sh` creates the `plc` user the runtime runs as. Log in as `qnxuser`, become root (`su`), and add your public key to root's `.ssh/authorized_keys` (folder mode 700, file 600). Then set `QNX_PI_USER=root` in `qnx/local.env`; the Pi's other settings and their defaults are in `qnx/local.env.example`. Not checked on the image yet: the root password, and whether its SSH server lets root in. The scripts keep the Pi's host key in `~/.ssh/known_hosts_qnxpi`.
3. **Wire it** as in the table, and **check the wiring:** `PLANT=bench qnx/pi-check.sh`. It asks before anything moves and says PASS, FAIL or SKIP for: `rpi_gpio` present, the motor light blinking, both beams reading clear and blocked, the servo sweeping, and, with the line running, a gate-beam break logged, an arrival-beam break starting a box, and the runtime terminated while the gate is out, with the motor light going off and the servo swinging back to closed. The encoder step is skipped. It ends with any `line.conf` changes it suggests.
4. **Deploy:** `QNX_BOARD=pi PLANT=bench qnx/deploy.sh`. It builds for aarch64le and writes `plant = bench` into the Pi's copy of `line.conf`; the repo's copy stays `sim`. The line lives in `/data/plc` (`QNX_PI_DIR`; not checked on the image yet).
5. **Set the servo's end points:** `PLANT=bench qnx/calibrate.sh`. Only the servo step: try pulse widths until the arm's closed (`servo_home_us`) and divert positions look right. The belt is simulated, so there is nothing else to measure.
6. **Run it:** `QNX_BOARD=pi qnx/line-up.sh start gate_time`, pass a hand through the arrival beam for each box, and watch `http://qnxpi.local:8080/`. `qnx/line-up.sh stop` leaves the pins safe.
7. **Run the demo:** `QNX_BOARD=pi PLANT=bench qnx/demo-pi.sh`. The same four beats and checks as `qnx/demo-sim.sh`. For each box the script waits for a hand through the arrival beam (Enter sends `box` instead; `BOX=cmd` always does). The termination beat reports both the time to the safe latch and the time the pins were written. `GATE_KILL=1` terminates the runtime while a box's gate is out, so the servo has to swing home. Each beat prints PASS or FAIL with its numbers.

To rehearse the bench path without a Pi: `DRY=1 PLANT=bench qnx/demo-pi.sh` builds lineplant and linekill with the Pi backend for x86_64, and runs them on the VM against `fake_rpi_gpio` (`qnx/tools/fake_rpi_gpio.c`), a stand-in for QNX's `rpi_gpio` that answers the same messages and logs every pin write. The script breaks the stand-in's beams itself. It is not QNX's `rpi_gpio` and not hardware: it checks our side of the messages and the bench logic, and its times are QEMU's. Two rehearsal runs, all beats passing, one of them terminating the runtime while the gate was out: [docs/evidence/bench-rehearsal-stand-in-2026-12-04.txt](docs/evidence/bench-rehearsal-stand-in-2026-12-04.txt).

`build/bin/gpiotool` (aarch64le only) sets, reads, counts and sweeps single pins through `rpi_gpio` without lineplant, for when something does not respond and you need to know whether it is the wiring.

### Logic analyzer

An 8-channel USB logic analyzer shows the pin edges on a trace, next to `linekill`'s printed time. The analyzer is here, and PulseView and sigrok-cli are installed (on Ubuntu 24.04: `sudo apt install pulseview sigrok-cli sigrok-firmware-fx2lafw`). **No pin-edge capture has been made yet**, because nothing has run on the Pi yet. These analyzers are usually the fx2lafw kind sigrok supports; check that it shows up in `lsusb` when plugged in.

| Channel | Pin | What it shows |
|---|---|---|
| D0 | header 18, GPIO 24 | the marker: `linekill -m` raises it just before it terminates the runtime |
| D1 | header 35, GPIO 19 | the motor light: falls when the close handler writes it off |
| D2 | header 12, GPIO 18 | the servo's 50 Hz pulses: 2.0 ms wide at divert, 1.0 ms at closed (the defaults) |
| D3 (optional) | header 15, GPIO 22 | the arrival beam |
| GND | header 30 | |

1. Start the line on the Pi and Start it from the screen, so the motor light is lit.
2. In PulseView: driver fx2lafw, 4 MHz sample rate (0.25 µs steps), 2 s, trigger D0 rising. Start the capture; it waits for the trigger. Or from a terminal: `sigrok-cli -d fx2lafw --config samplerate=4m --channels D0=marker,D1=light,D2=servo --triggers D0=r --wait-trigger --time 2s -o build/trace.sr` (not run yet).
3. Terminate the runtime while the gate is out: `ssh root@qnxpi.local 'cd /data/plc && bin/linekill -m -g 20000'`, and pass a hand through the arrival beam. linekill waits for the gate to open and stay out 120 ms (`-G <ms>` changes that; the servo moves once per 20 ms frame), raises the marker, terminates the runtime with `kill -9`, and prints the times.
4. Put PulseView's two cursors on D0's rising edge and D1's falling edge. That gap is the marker-to-motor-light time. linekill prints "marker GPIO 24 raised X ms before the kill" and "pins written safe Y ms after the kill": the gap should be about X + Y. It runs a little short of that, because linekill stamps the pins time after its last write (the servo), and the motor light is written first. On D2 the pulses go from 2.0 ms to 1.0 ms at the servo's next 20 ms frame. The arm then still needs its swing time.
5. Save the capture (`File > Save`) in `docs/evidence/` with the linekill output beside it.

## What runs where

| Process | What it does |
|---|---|
| `plc_main` | The OpenPLC runtime core, unmodified apart from `patches/`, built with `qcc`/`q++`. Runs as the user `plc`. Loads the program module, scans it every 10 ms, takes STOP/START on its control socket. |
| `libconveyor_plugin.so` | OpenPLC native plugin: claims the outputs on `/dev/plc`, then each scan fetches the beams, run switch and encoder with one `devctl()` and sends the motor and gate back with another. |
| `lineplant` | The conveyor's I/O owner, and in simulation its physics. Serves `/dev/plc`. Switches the outputs off when the runtime's connection closes. Holds them at their last values during a program change. With `plant = bench` it keeps simulating the belt on the Pi and drives the motor light and the servo, and reads the beams, through `rpi_gpio`. |
| `linesup` | Supervisor: starts the runtime at a stated priority; if it ends or its scan stalls, makes sure motor and gate are off, restarts it and holds the outputs until Start. |
| `hmi-server` | Serves the operator screen in `hmi/` and the line state as JSON and Server-Sent Events ([hmi/CONTRACT.md](hmi/CONTRACT.md)). |

## The ladder programs

| Program | Rung | I/O |
|---|---|---|
| `gate_time` | On the arrival edge, a 1.5 s `TON` timer (300 mm at 200 mm/s) opens the gate for 200 ms. | `%IX0.0` arrival beam, `%IX0.1` gate beam, `%IX0.2` run switch, `%ID0` encoder, `%QX0.0` motor, `%QX0.1` gate |
| `gate_position` | On each arrival edge, queue `encoder + 3000` (300 mm) for that box; open the gate when the encoder reaches the position of the box at the front of the queue. Boxes 45 mm apart are each diverted on their own gate opening ([F24](FACTS.md#the-line)). | same |

The Editor projects are in `editor-projects/`; `programs/` holds what the Editor's compiler generated from them. `editor-projects/ldgen.py` takes the 1.5 s, the 3000 counts and the 200 ms from `config/line.conf`, so after `qnx/calibrate.sh` has measured the belt the rungs are regenerated from the real numbers.

This repo is a port, not a copy: it pins [OpenPLC Runtime v4](https://github.com/Autonomy-Logic/openplc-runtime) at `v4.4.0` (`4bae930`), fetches it at build time and applies five small patches. [UPSTREAM.md](UPSTREAM.md) has the pins, the patches and their upstream PR and issues.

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

## What we'll tell you before you find it

- **The conveyor is simulated, and stays simulated on the Pi.** There is no physical belt. The Raspberry Pi 5 bench rig makes the outputs and the beams real: the motor light, the gate servo and two hand-triggered break-beams. The belt, its motor, the encoder and the boxes are simulated on the Pi, and a hand through the arrival beam starts a simulated box. The bench backend is written and builds, but the aarch64le build has not run on a Pi yet. Where `plant/pi_io.c` relies on how `rpi_gpio` behaves beyond its header, the line says `[unverified]`. The bench path has run only on the VM, against a stand-in for `rpi_gpio` that I wrote (`qnx/tools/fake_rpi_gpio.c`).
- **On the bench, "gate closed" means the closed pulse was commanded, not that the gate was sensed closed.** The servo has no feedback: it gets the closed pulse at its next 20 ms frame and then needs its swing time to get there. Nothing reads its position back.
- **"Safe" is a software latch.** lineplant (or the supervisor, as the second line) sets a flag and clears the motor and gate values, and the plant's 1 ms tick keeps them off while it is set. The 0.15 ms median is the time to that flag; in simulation the belt stops at the next tick, under 1.2 ms after termination with the laptop host quiet and up to 5.5 ms in other runs. It is not a safety function and nothing certifies it; on a real machine the emergency stop stays in hardware. [FACTS.md](FACTS.md#what-safe-means-here) says exactly what it does.
- **The timings come from a virtual machine on a laptop, and the laptop's load moves them.** With the laptop quiet, the time from `kill -9` to the safe latch was 0.099 to 0.155 ms over 15 terminations. With every laptop core busy, 5 terminations with the VM idle took 0.200 to 3.610 ms, while 10 with the VM's own CPUs busy stayed at 0.120 to 0.175 ms. Terminating after the tool has waited, as it does to catch the gate out, reads slower: a median 0.22 ms over 54, because the VM's CPUs go idle while it waits; with them kept busy, 0.16 ms. Every recorded termination is counted in the range, including the gallery runs made while Chrome captured the screen ([FACTS.md](FACTS.md#timing-on-qemu)). The Pi has no host under it, and its numbers will replace these.
- **The runtime and the screen's server run as their own users; the plant and the supervisor still run as root.** `plc_main` runs as `plc` and keeps two abilities beyond a plain user's: priorities up to 99 and locking its memory ([F25](FACTS.md#qnx-features-used)). The screen's server, hmi-server, drops to its own user, `plchmi`, after opening `/dev/plc` ([F26](FACTS.md#qnx-features-used)). lineplant and the supervisor still run as root: lineplant needs it to attach `/dev/plc`, and the supervisor to start the runtime as another user. Switching to the old shared-memory path (`QNX_IO_DEVCTL=0`) puts the runtime back to root, because it then maps the root-only block.
- **A dead runtime's close is served at priority 10, not at lineplant's 49.** I gave lineplant's `/dev/plc` thread FIFO 49 so the close would come first. The kernel trace showed QNX doesn't work that way: the thread takes each sender's priority, and the close comes from the dying process at 10. So far the latch has come 0.096 to 4.091 ms after a termination ([F3](FACTS.md#the-line)), and the load tests run their load at 9, below it. On the Pi, measure it with other work above 10 ([F28](FACTS.md#qnx-features-used)).
- **Two switches turn the new paths off:** `QNX_IO_DEVCTL=0` (the runtime's plugin uses shared memory again) and `QNX_SAFE_ON_CLOSE=0` (only the supervisor makes the outputs safe). `qnx/demo-sim.sh` passes all beats either way.
- **Until 2026-12-09 the encoder rung tracked one box at a time.** I found it while filming: with boxes placed 1.3 s apart, a second box broke the arrival beam before the first reached the gate and replaced its gate position, so the first went past undiverted and only the last of three was sorted. Each arrival now queues its own gate position, and every box 45 mm or more behind the one ahead was diverted on its own gate opening. The timer rung, `gate_time`, still tracks one box at a time: a box that arrives less than about 1.8 s after the one ahead is not seen. It is the rung the demo shows missing, kept as drawn ([F24](FACTS.md#the-line), [docs/evidence/box-spacing-2026-12-09.txt](docs/evidence/box-spacing-2026-12-09.txt)).
- **The scan pauses for about 0.6 s during a program change.** The outputs hold their last values, so the belt keeps moving, but a box that reaches the arrival beam in that window is seen by neither program.
- **A program change runs at QNX's ordinary priority, 10.** With every CPU busy at 9 it still takes about 0.6 s in the same process, and a terminated runtime is back and scanning 1.7 s later (simulated line, QEMU; [F11](FACTS.md#real-time)). A load at 10 or above would compete with it; I have not tested that. The scan and the path from termination to safe outputs run far above it.
- **OpenPLC's own tests: the 25 host tests pass on QNX, after two more small patches the tests turned up (0004, 0005).** The 25 are 9 core runtime tests, the HMI plugin's test and 15 cases of its bad-manifest test. The Unity/CMock unit tests in `tests/*.c` are not run: they need Ceedling, which is not in upstream's tree, and I have not installed it. Upstream's Modbus pytest runs on QNX's Python: 69 of 73, and the 2 tests that fail are in folders upstream's own CI skips ([F27](FACTS.md#the-port)). By code reading, the 2 that fail are not QNX-specific. The same 2 tests fail the same way on upstream's own development branch, as OpenPLC's [pull request 227](https://github.com/Autonomy-Logic/openplc-runtime/pull/227) records ([F27a](FACTS.md#the-port)). The web tests don't apply, because the web stack isn't ported.
- **One demo run in the first close-path set failed a check.** Run 3 of five in [docs/evidence/close-path.txt](docs/evidence/close-path.txt) (2026-12-03) logs `FAIL  runtime restarted, outputs held until Start` and `SOME BEATS FAILED`. The belt was held and the outputs were latched safe (`belt.running: false`); what failed was the supervisor's state, `RESTARTING` instead of `SAFE_STATE`. Two causes, both fixed. The supervisor's 5 ms watchdog had ticked in the half millisecond between lineplant's close and the supervisor's own `waitpid()`, and the flag it set then was not cleared at the restart, so the state stayed `RESTARTING` until Start (`linesup` now clears it at every restart). And the check read the state once, right after the restarted runtime said RUNNING; it now waits up to 10 s for the held state. The whole set was run again on 2026-12-04 with both fixes, 7 of 7 runs passing: [docs/evidence/close-path-2026-12-04.txt](docs/evidence/close-path-2026-12-04.txt) ([FACTS.md](FACTS.md#runs-that-failed)).
- **The rungs were not drawn by hand in the Editor's window yet.** The projects were written by `editor-projects/ldgen.py` in the Editor's file format and compiled by the Editor's own CLI.
- **The OpenPLC web server doesn't run on QNX.** Its Python plugins do: OpenPLC's Modbus TCP server runs inside the runtime with `MODBUS=1`, read-only from my side so far (I read coils and inputs, never write) ([F27](FACTS.md#the-port)). There is no EtherCAT. Programs are compiled on the host and copied over, and START/STOP go through `plcctl`. Each project declares a placeholder remote Modbus device so the Editor accepts its I/O; that device is never started (it is not the server above).
- The runtime logs `Log socket connection failed` once a second, because the web server's log listener isn't there. It is harmless.
- Every timing here is this project's own, on my setup. None is a comparison with another operating system.

## How this was built

I built this with Claude Code, an AI coding agent, doing most of the typing: the port's build files and patches, the plant, the supervisor, the scripts, and the measurements. Every claim had to survive a run on the QNX target, and the numbers in FACTS.md come from commands you can run again. The OpenPLC runtime itself is upstream's code; this repo only adds five small patches to it. The operator screen was designed and built the same way, from screenshots of the running line. QNX has written about porting open-source software to QNX with AI coding agents, where the agent proves each claim with command output and a person decides what ships ([QNX blog, 2026-10-29](https://qnx.software/en/blog/2026/porting-to-qnx-with-ai-coding-agents)). This port was built the same general way. The checks I wouldn't skip were OpenPLC's own tests ([F12](FACTS.md#the-port), [F27](FACTS.md#the-port)), ten programs other people wrote ([F23](FACTS.md#the-port)) and a kernel trace of the stop ([F28](FACTS.md#qnx-features-used)).

## Licence

GPL-3.0-only, the same as OpenPLC Runtime. The STruC++ runtime headers used by the program modules carry their runtime exception. The 3D view uses three.js 0.187.0, vendored unchanged in `hmi/vendor/three/` under its MIT licence.
