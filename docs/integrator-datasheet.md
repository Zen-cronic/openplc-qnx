[Version française](fr/integrator-datasheet.md)

# The OpenPLC runtime on QNX 8.0: one page for integrators

This one-page sheet is for machine builders and controls integrators deciding whether to test Latcho (a port of the open-source OpenPLC runtime to QNX 8.0). You get what works today, the measured scan and crash-stop numbers, security isolation, and what is not built yet. Every measured number comes from a simulated conveyor in a QNX 8.0 virtual machine on the host laptop and links to [FACTS.md](../FACTS.md).

## What you get

- **OpenPLC Runtime v4.4.0 built for QNX 8.0.** Upstream OpenPLC (open-source software for a programmable logic controller, or PLC) at a pinned commit, plus five small patches ([F13](../FACTS.md#the-port)). All five patches are in open pull requests to OpenPLC ([F14](../FACTS.md#the-port)).
- **Your OpenPLC Editor programs.** You draw or write the program in the OpenPLC Editor, QNX's C++ compiler builds it, and a script loads it into the running target ([F16](../FACTS.md#the-port)). Ten programs published by other people ran with every checked output matching values worked out from source before the run; seven needed a project-settings adjustment (declaring I/O or removing duplicate globals), and none needed a program source change ([F23](../FACTS.md#the-port)).
- **Live program swaps without a restart.** A new program loads into the same runtime process ([F5](../FACTS.md#the-line)). The scan (the repeating read-run-write loop) pauses about 0.6 s while outputs hold their last values, so the belt keeps moving and a box reaching the arrival beam in that window is missed ([F6, F7](../FACTS.md#the-line)). Swap programs when no box is between the beam and the gate.
- **A separate I/O driver that owns the outputs.** `lineplant` runs as its own process and serves `/dev/plc` (a QNX resource manager, a user-space process behind a device path). The runtime has no other path to the motor or gate ([F21, F25](../FACTS.md#qnx-features-used)).

## What it runs on

| Target | Status |
|---|---|
| QNX OS 8.0 on x86_64, a QEMU virtual machine (SDP 8.0.5 or later, built with 8.0.6) | Everything on this page was measured here |
| QNX OS 8.0 on aarch64le, Raspberry Pi 5 | Builds with 0 warnings ([F15](../FACTS.md#the-port)). The bench run hasn't happened yet |

## I/O and fieldbus

- **Simulated I/O today.** On the virtual machine, `lineplant` simulates the conveyor: an arrival beam, an encoder, a motor and a divert gate. The runtime exchanges inputs and outputs with `lineplant` in two QNX messages per scan ([F21](../FACTS.md#qnx-features-used)).
- **Real pins next, on the Pi 5.** The bench build of `lineplant` drives the Pi's GPIO (general-purpose input/output pins) through QNX's GPIO driver: a light standing in for the motor, a gate servo and two break-beams, while the belt stays simulated. The backend is written and builds, and has not run on a Pi yet. See [Bench wiring](raspberry-pi.md#bench-wiring). Supporting other I/O hardware means writing another `lineplant` backend, using `plant/pi_io.c` as the pattern.
- **10 ms scan under load.** The ladder program scans every 10 ms ([F8](../FACTS.md#real-time)). With every CPU busy for 10 minutes, 0 of 60,347 scans started more than 15 ms after the previous one, and scan intervals stayed between 9.66 and 10.38 ms ([F10](../FACTS.md#real-time)).
- **Modbus TCP, tested read-only so far.** OpenPLC's built-in Modbus TCP server (a standard factory network protocol) runs inside the runtime over QNX's network stack. A host client polled the motor, gate and both beams for 12 s: 541 reads, every one answered ([F27](../FACTS.md#the-port)). Writes are not tested yet. OpenPLC's own Modbus tests pass 69 of 73 on QNX; the 4 failures are the same 2 tests kept in two folders, and those 2 fail the same way on upstream's own development branch ([F27a](../FACTS.md#the-port)).
- **Not included.** OpenPLC's web server, its upload page and EtherCAT (an industrial Ethernet fieldbus) are not ported. You compile programs on your computer and copy them to the target.

## When the runtime stops

| What happens | Measured |
|---|---|
| The runtime is terminated (`kill -9`). The QNX kernel closes its connection to `/dev/plc`, and `lineplant` turns the motor and gate off | median 0.15 ms, 0.096 to 4.09 ms, over 205 terminations ([F3](../FACTS.md#the-line)) |
| The backup path: the supervisor, the process that restarts the runtime, turns them off on its own | median 0.68 ms ([F3a](../FACTS.md#the-line)) |
| The supervisor restarts the runtime, and the simulated belt stays stopped until a person presses Start | stayed stopped in 7 of 7 runs ([F4](../FACTS.md#the-line)), scanning again about 1.7 s later ([F11](../FACTS.md#real-time)) |
| The runtime hangs instead | In 5 tests with the runtime frozen by `SIGSTOP`, the outputs kept their last values until the supervisor's watchdog intervened. It terminated the runtime and latched the outputs off 994.97 to 1002.80 ms after the freeze ([F32](../FACTS.md#the-line)). |
| Long run, terminated every 5 minutes for 35.9 hours with both VM CPUs busy | 423 of 423 terminations passed: outputs off in a median 0.138 ms (0.096 to 0.762 ms), belt held until Start, running again after Start. 233 of 12,799,006 scans came late (more than 15 ms after the one before), 223 of them in under two hours of heavy work on the host laptop. Cause not confirmed ([F30](../FACTS.md#real-time)) |

Here, "off" is a software latch in `lineplant` that holds the motor off and the gate closed until a person presses Start. [FACTS.md](../FACTS.md#what-safe-means-here) explains exactly what the latch does.

## Permissions and security policy

- **Non-root runtime.** The runtime runs as user `plc`, not root, keeping two abilities a plain user lacks: real-time priorities 1 to 99 and memory locking (pinning RAM in place) ([F25](../FACTS.md#qnx-features-used)).
- **Privilege boundaries verified.** A test process launched the same way gets what OpenPLC needs and is refused priority 100, the line's shared memory, registering a device path and becoming root. All 13 checks went as expected ([F26](../FACTS.md#qnx-features-used)).
- **Enforced security policy on a second image.** On a second QEMU image, the line runs under an enforced QNX security policy (`secpol`, which confines each process to what it was seen to use), and the demo passes every step ([F29](../FACTS.md#qnx-features-used)).
- **Remaining root processes.** `lineplant` and the supervisor still run as root.

## Not done

- **Not a safety function.** Nothing here is certified. On a real machine, the emergency stop and guarding stay in hardware.
- **No hardware run yet.** The Pi bench run hasn't happened yet, so nothing has run on a Pi. There is no physical belt, and on the Pi bench the belt stays simulated.
- **No restart for `lineplant` or the supervisor.** Nothing restarts either process if it exits, and what the Pi's pins do when `lineplant` exits is not tested yet ([P11](../FACTS.md#on-the-raspberry-pi-5)).
- **Virtual-machine timing.** Load on the host laptop shifts the guest's timings ([Timing on QEMU](../FACTS.md#timing-on-qemu)). Hardware runs on the Pi will replace these numbers.
- **One maintainer.** The five patches live in this repository until upstream accepts them, and the port builds against a pinned upstream commit.

## Try it in about an hour

You need a Linux computer with KVM (Linux virtualisation) and a free [QNX Everywhere](https://qnx.software/en/developers/get-started/qnx-everywhere) licence, which covers learning, evaluation and prototyping. Follow [Run Latcho yourself](run.md); `qnx/demo-sim.sh` runs all four demo steps and finishes with `ALL BEATS PASS`.

Shipping a commercial product on QNX requires a commercial licence. QNX Launchpad offers commercial SDP 8.0 (the QNX Software Development Platform) to qualifying companies with up to $10 million in annual revenue ([QNX, 2026-10-14](https://qnx.software/en/press-release/2026/qnx-launchpad-introduced-to-help-startups-build-and-scale-mission-critical-products)).

## Licence

GPL-3.0-only, matching OpenPLC Runtime. See [Licence](../README.md#licence) in the README for full details.
