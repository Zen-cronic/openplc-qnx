# The OpenPLC runtime on QNX 8.0: one page for integrators

For a machine builder or controls integrator deciding whether to try it. Every measured number links to how it was measured in [FACTS.md](../FACTS.md), and the two blanks in braces are results still to come. All the numbers come from a simulated conveyor in a QNX 8.0 virtual machine on my laptop.

## What you get

- **OpenPLC Runtime v4.4.0 built for QNX 8.0.** Upstream's code at a pinned commit, plus five small patches ([F13](../FACTS.md#the-port)). All five are in pull requests to OpenPLC, still open ([F14](../FACTS.md#the-port)).
- **Your OpenPLC Editor programs.** The Editor compiles the ladder, QNX's C++ compiler builds it, and it loads into the running runtime ([F16](../FACTS.md#the-port)). Ten programs other people published ran with every checked output matching outputs worked out from their source before the run. Seven needed a project setting changed first (I/O declared, or repeated globals removed), and none needed a source change ([F23](../FACTS.md#the-port)).
- **Program changes without a restart.** The new program loads into the same process ([F5](../FACTS.md#the-line)). The scan pauses about 0.6 s and the outputs hold their last values, so the belt keeps moving, and a box that reaches the arrival beam in that window is not seen ([F6, F7](../FACTS.md#the-line)). Change programs with no box between the beam and the gate.
- **An I/O driver that owns the outputs.** `lineplant` is a separate process that serves the line's I/O at `/dev/plc`. The runtime has no other way to the outputs ([F21, F25](../FACTS.md#qnx-features-used)).

## What it runs on

| Target | Status |
|---|---|
| QNX OS 8.0 on x86_64, a QEMU virtual machine (SDP 8.0.5 or later, I used 8.0.6) | Everything on this page was measured here |
| QNX OS 8.0 on aarch64le, Raspberry Pi 5 | Builds with 0 warnings ([F15](../FACTS.md#the-port)). Bench run pending: {PI_BENCH} |

## I/O and fieldbus

- **Simulated I/O today.** On the VM, `lineplant` also simulates the conveyor: an arrival beam, an encoder, a motor and a divert gate. The runtime exchanges inputs and outputs with it in two QNX messages per scan ([F21](../FACTS.md#qnx-features-used)).
- **Real pins next, on the Pi 5.** The bench version of `lineplant` drives the Pi's GPIO through QNX's own GPIO driver: a light standing in for the motor, a gate servo and two break-beams, while the belt stays simulated. It is written and builds, and has not run on a Pi yet. The wiring is in the README, under [Bench wiring](../README.md#bench-wiring). Other I/O means another `lineplant` backend, with `plant/pi_io.c` as the example.
- **Scan.** Every 10 ms ([F8](../FACTS.md#real-time)). With every CPU busy for 10 minutes, 0 of 60,347 scans started more than 15 ms after the one before, and the time between scan starts stayed 9.66 to 10.38 ms ([F10](../FACTS.md#real-time)).
- **Modbus TCP, tested read-only so far.** OpenPLC's own Modbus server runs inside the runtime over QNX's network stack. A client polled the motor, the gate and both beams for 12 s: 541 reads, every one answered ([F27](../FACTS.md#the-port)). I have not tested writes. OpenPLC's own Modbus tests pass 69 of 73. The 4 failures are the same 2 tests, kept in two folders, and those 2 fail the same way on upstream's own development branch ([F27a](../FACTS.md#the-port)).
- **Not there.** OpenPLC's web server and upload page, and EtherCAT. Programs are compiled on your computer and copied over.

## When the runtime stops

| What happens | Measured |
|---|---|
| The runtime is terminated (`kill -9`). The QNX kernel closes its connection to `/dev/plc`, and `lineplant` turns the motor and gate off | median 0.15 ms, 0.096 to 4.09 ms, over 205 terminations ([F3](../FACTS.md#the-line)) |
| The backup path: the supervisor, the process that restarts the runtime, turns them off on its own | median 0.68 ms ([F3a](../FACTS.md#the-line)) |
| The supervisor restarts the runtime, and the simulated belt stays stopped until a person presses Start | stayed stopped in 7 of 7 runs ([F4](../FACTS.md#the-line)), scanning again about 1.7 s later ([F11](../FACTS.md#real-time)) |
| The runtime hangs instead | the supervisor stops it when no scan has reported for 50 ms. Not timed |
| Long run, terminated every 5 minutes | {SOAK} |

"Off" is a flag in `lineplant` that keeps the motor off and the gate closed until Start. It is software, and [FACTS.md](../FACTS.md#what-safe-means-here) says exactly what it does.

## Permissions and security policy

- The runtime runs as its own user, `plc`, not root. It keeps two abilities a plain user lacks: priorities 1 to 99 and memory locking ([F25](../FACTS.md#qnx-features-used)).
- A test process started the same way gets what OpenPLC uses, and is refused priority 100, the line's shared memory, creating a device path and becoming root. All 13 checks went as expected ([F26](../FACTS.md#qnx-features-used)).
- On a second QEMU image the line runs under an enforced QNX security policy that gives each process just what it was seen to use, and the demo passes every step ([F29](../FACTS.md#qnx-features-used)).
- `lineplant` and the supervisor still run as root.

## Not done

- **Not a safety function.** Nothing here is certified. On a real machine the emergency stop and guarding stay in hardware.
- **No hardware run yet.** Nothing has run on the Pi: {PI_BENCH}. There is no physical belt, and on the Pi bench the belt stays simulated.
- **Nothing restarts `lineplant` or the supervisor** if either one ends. What the Pi's pins do then is not tested ([P11](../FACTS.md#on-the-raspberry-pi-5)).
- **Virtual-machine timing.** Load on the laptop moves the numbers ([Timing on QEMU](../FACTS.md#timing-on-qemu)). The Pi's numbers will replace them.
- **One maintainer.** The five patches stay in this repo until upstream takes them, and I rebuild against a pinned upstream commit.

## Try it in about an hour

You need a Linux computer with KVM and a free [QNX Everywhere](https://qnx.software/en/developers/get-started/qnx-everywhere) licence, which covers learning, evaluation and prototyping. The five steps are in the README, under [Run it yourself](../README.md#run-it-yourself). `qnx/demo-sim.sh` runs the line and ends with `ALL BEATS PASS`.

Shipping a product on QNX needs a commercial licence. QNX Launchpad offers commercial SDP 8.0 to qualifying companies with up to $10 million in annual revenue ([QNX, 2026-10-14](https://qnx.software/en/press-release/2026/qnx-launchpad-introduced-to-help-startups-build-and-scale-mission-critical-products)).

## Licence

GPL-3.0-only, the same as OpenPLC Runtime. The details are in the README, under [Licence](../README.md#licence).
