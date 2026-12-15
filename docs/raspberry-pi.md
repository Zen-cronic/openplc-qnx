[Version française](fr/raspberry-pi.md)

# Latcho on the Raspberry Pi 5

This page covers the Raspberry Pi 5 bench rig for Latcho (back to the [README](../README.md)). You get what is real versus simulated on the Pi, the full wiring table, step-by-step bring-up instructions and how to measure pin shutoff timing on a logic analyzer.

The next hardware step is a **bench rig**: the same Latcho build running on a Raspberry Pi 5 under QNX 8.0 with `plant = bench` in `config/line.conf`. The conveyor belt stays simulated on the Pi, while the GPIO (general-purpose input/output) pins are real: the Pi drives a motor light (an LED standing in for the belt motor) and an MG90S gate servo, and reads two IR (infrared) break-beams broken by hand. Nothing else changes: the runtime, its plugin, the supervisor and the operator screen still talk to `/dev/plc`. Only the `aarch64le` (ARM, the Pi 5's architecture) build includes this backend (the `x86_64` build refuses `plant = bench` at startup), and **none of it has run on a Pi yet**.

| | Real or simulated | How lineplant does it |
|---|---|---|
| Belt, its motor, the encoder, the boxes | Simulated on the Pi | Runs the same 1 ms tick as on the VM to move the belt and boxes and calculate the encoder count. The PLC sees the simulated beams, so its rungs act on the simulated box |
| Motor light | Real (GPIO 19) | Mirrors the motor output (lit when the motor is on). Driven as plain on/off rather than PWM (pulse-width modulation) so it produces one clean falling edge when turned off |
| Gate servo | Real (GPIO 18) | Driven by 50 Hz PWM from QNX's `rpi_gpio` resource manager (the Pi 5's RP1 chip provides hardware PWM on GPIO 18 and 19). If `rpi_gpio` refuses PWM, setting `servo_drive = pulse` makes a lineplant thread time the pulses itself on a timer pulse |
| Arrival break-beam | Real (GPIO 22) | Passing a hand through the beam starts one simulated box at the arrival beam. Extra breaks within `beam_holdoff_ms` (300 ms) are ignored so one hand pass creates one box. `echo box > /dev/plc` still works as a fallback (`plant/lineplant.c:209-251`) |
| Gate break-beam | Real (GPIO 23) | Logs an event ("Real gate beam broken (logged only)") without moving the simulated box |
| Runtime terminated | Real pins | When the runtime's `/dev/plc` connection closes, lineplant's close handler sets the safe latch and writes the motor light off and the servo's closed pulse width before returning (`plant/lineplant.c:415-422`, `plant/pi_io.c:331-341`). SIGTERM does the same, and `linekill` prints when the pins were written |

Running `cat /dev/plc` reports which plant backend is active and lists the real beams on their own line; `/api/state` exposes them as `real_beams` ([hmi/CONTRACT.md](../hmi/CONTRACT.md)).

`plant/pi_io.c` sends the messages defined in QNX's own `sys/rpi_gpio.h` header from [qnx/Raspberry-Pi-Hardware-Component-Samples](https://github.com/qnx/Raspberry-Pi-Hardware-Component-Samples) (`common/system/gpio/`), matching how QNX's client library and samples use them. `scripts/fetch-upstream.sh` fetches that folder at a pinned commit rather than storing it in this repo. Any detail the header does not document is marked `[unverified]` in `plant/pi_io.c`, and `qnx/pi-check.sh` checks each one on boot.

A separate mode, `plant = pi`, for a physical belt with an encoder and a DRV8871 motor driver, remains in the code and `config/line.conf`, but it is not being built and has not run.

## Bench wiring

Pin numbers below use BCM GPIO numbering (matching `config/line.conf`), alongside the physical pin on the 40-pin header. The Pi's GPIO is 3.3 V only, so nothing at 5 V may touch a GPIO pin. Share ground across the Pi, the servo's power supply and the logic analyzer.

| Part | Wire | Pi 5 header pin | GPIO | `line.conf` |
|---|---|---|---|---|
| Motor light | GPIO 19 to a 220 Ω resistor (330 Ω also works), to the LED's long leg; the short leg to ground | 35, ground 39 | 19 | `pin_motor_pwm` |
| MG90S gate servo | signal (orange) | 12 | 18 | `pin_servo` |
| | power (red), ground (brown) | its own 5 V 2 A wall supply (5.5 × 2.1 mm plug) through a barrel-to-screw-terminal jack: + to red, − to brown, and − also to Pi ground (pin 34). **Never the Pi's 5 V pins (2 and 4)** | | |
| Arrival break-beam | receiver signal | 15 | 22 | `pin_arrival` |
| Gate break-beam | receiver signal | 16 | 23 | `pin_gate_beam` |
| Both break-beams (ECSiNG QT30CM, 5 V, NPN open-collector output) | emitter and receiver power (red), ground (black); the receiver's signal (yellow or white) goes straight to its GPIO with **no external pull-up**: the plant turns on the Pi's internal pull-up to 3.3 V. Before connecting a signal wire, power the receiver and check with a meter that the signal never reads 5 V | 2 (5 V: both pairs draw about 60 mA; the servo still never uses it), 20 and 25 | | `beam_blocked_level` (pi-check shows it) |
| Logic analyzer marker (optional) | `linekill -m` raises it just before it terminates the runtime | 18 | 24 | `pin_marker` |
| Logic analyzer ground | | 30 | | |

The bench rig uses no physical encoder or motor driver, so `pin_encoder_a` and `pin_motor_dir` are unused.

## Bring-up

1. **Flash the QNX quick start image for the Pi 5.** Install `com.qnx.qnx800.quickstart.rpi5` from QNX Software Center, write it to the card and boot. The Pi answers as `qnxpi.local` with default user `qnxuser`.
2. **Enable SSH as root.** The deploy and plant scripts need root because lineplant attaches `/dev/plc` and `qnx/deploy.sh` creates the `plc` user that runs the runtime. Log in as `qnxuser`, switch to root (`su`), and add your public key to root's `.ssh/authorized_keys` (folder mode 700, file mode 600). Then set `QNX_PI_USER=root` in `qnx/local.env` (other Pi settings and defaults are in `qnx/local.env.example`). Two image details are not checked yet: the root password and whether the SSH server permits root login. The scripts store the Pi's host key in `~/.ssh/known_hosts_qnxpi`.
3. **Wire the rig and verify each pin.** Follow the wiring table above, then run `PLANT=bench qnx/pi-check.sh`. It prompts before moving anything and prints PASS, FAIL or SKIP for: `rpi_gpio` running, the motor light blinking, both beams reading clear and blocked, the servo sweeping, and, with the line running, a gate-beam break logged, an arrival-beam break starting a box, and terminating the runtime while the gate is out so the motor light turns off and the servo swings back to closed. It skips the encoder step and prints any suggested `line.conf` edits at the end.
4. **Deploy the build.** Run `QNX_BOARD=pi PLANT=bench qnx/deploy.sh`. This builds for `aarch64le` and writes `plant = bench` into the Pi's copy of `line.conf`, leaving the repo's copy as `sim`. Files deploy to `/data/plc` (`QNX_PI_DIR`; path not checked on the image yet).
5. **Calibrate the servo endpoints.** Run `PLANT=bench qnx/calibrate.sh`. Only the servo step runs: try pulse widths until the arm's closed (`servo_home_us`) and divert positions look right. Because the belt is simulated, nothing else needs calibration.
6. **Start the line.** Run `QNX_BOARD=pi qnx/line-up.sh start gate_time`, break the arrival beam by hand for each box, and watch the operator screen at `http://qnxpi.local:8080/`. Running `qnx/line-up.sh stop` leaves the pins safe.
7. **Run the four-step demo.** Run `QNX_BOARD=pi PLANT=bench qnx/demo-pi.sh`. It runs the same four beats and checks as `qnx/demo-sim.sh`. For each box, the script waits for a hand through the arrival beam (pressing Enter sends `box` instead; `BOX=cmd` always uses the command). The termination beat prints both the time to the safe latch and the time the pins were written. Passing `GATE_KILL=1` terminates the runtime while a box's gate is open so the servo has to swing closed. Each beat prints PASS or FAIL with its numbers.

You can rehearse the bench code without a Pi. Running `DRY=1 PLANT=bench qnx/demo-pi.sh` compiles `lineplant` and `linekill` with the Pi backend for `x86_64` and runs them in the VM against `fake_rpi_gpio` (`qnx/tools/fake_rpi_gpio.c`), a stand-in for QNX's `rpi_gpio` that answers the same messages and logs every pin write while the script breaks the stand-in's beams itself. This is not QNX's `rpi_gpio` and not real hardware: it checks the message framing and bench logic, and its timings are QEMU's. Two rehearsal runs passed every beat, including one that terminated the runtime while the gate was open: [docs/evidence/bench-rehearsal-stand-in-2026-12-04.txt](evidence/bench-rehearsal-stand-in-2026-12-04.txt).

If a component does not respond and you want to isolate wiring from software, `build/bin/gpiotool` (`aarch64le` only) sets, reads, counts and sweeps single pins directly through `rpi_gpio` without running `lineplant`.

## Logic analyzer

An 8-channel USB logic analyzer (a tool that records digital pin voltages over time) verifies pin shutoff timing independently from `linekill`'s software clock. The analyzer is on hand, with PulseView and `sigrok-cli` installed (on Ubuntu 24.04: `sudo apt install pulseview sigrok-cli sigrok-firmware-fx2lafw`). **No pin-edge capture has been made yet**, because nothing has run on the Pi yet. Most of these analyzers use the `fx2lafw` driver in sigrok; plug it in and check `lsusb` to confirm it appears.

| Channel | Pin | What it shows |
|---|---|---|
| D0 | header 18, GPIO 24 | the marker: `linekill -m` raises it just before it terminates the runtime |
| D1 | header 35, GPIO 19 | the motor light: falls when the close handler writes it off |
| D2 | header 12, GPIO 18 | the servo's 50 Hz pulses: 2.0 ms wide at divert, 1.0 ms at closed (the defaults) |
| D3 (optional) | header 15, GPIO 22 | the arrival beam |
| GND | header 30 | |

1. Start the line on the Pi and press Start on the operator screen so the motor light is lit.
2. Arm the capture in PulseView: select driver `fx2lafw`, 4 MHz sample rate (0.25 µs steps), 2 s duration, and trigger on D0 rising, then start capture so it waits for the trigger. From a terminal instead: `sigrok-cli -d fx2lafw --config samplerate=4m --channels D0=marker,D1=light,D2=servo --triggers D0=r --wait-trigger --time 2s -o build/trace.sr` (not run yet).
3. Terminate the runtime while the gate is open: run `ssh root@qnxpi.local 'cd /data/plc && bin/linekill -m -g 20000'` and pass a hand through the arrival beam. `linekill` waits for the gate to open and stay out 120 ms (`-G <ms>` changes that delay; the servo updates once per 20 ms frame), raises the marker pin, terminates the runtime with `kill -9`, and prints the timestamps.
4. Measure the gap in PulseView by placing cursors on D0's rising edge and D1's falling edge. That gap is the marker-to-motor-light time. `linekill` prints `marker GPIO 24 raised X ms before the kill` and `pins written safe Y ms after the kill`, so the measured gap should sit just under X + Y (because `linekill` stamps the pin time after writing the servo, and the motor light is written before the servo). On D2, the servo pulse width drops from 2.0 ms to 1.0 ms at the next 20 ms frame, after which the arm needs its mechanical swing time.
5. Save the capture (`File > Save`) in `docs/evidence/` alongside the `linekill` output.
