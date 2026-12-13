# Latcho on the Raspberry Pi 5

The bench rig: wiring, bring-up and the logic analyzer. Back to the [README](../README.md).

The next step is a **bench rig**: the same build on a Raspberry Pi 5 under QNX 8.0, with `plant = bench` in `config/line.conf`. The belt stays simulated, on the Pi itself. The pins are real: the Pi drives a motor light (an LED standing in for the belt motor) and the MG90S gate servo, and reads two IR break-beams that I break by hand. Nothing else changes: the runtime, its plugin, the supervisor and the screen see the same `/dev/plc`. Only the aarch64le build has this backend (the x86_64 build refuses `plant = bench` at start), and **none of it has run on a Pi yet**.

| | Real or simulated | How lineplant does it |
|---|---|---|
| Belt, its motor, the encoder, the boxes | Simulated on the Pi | Exactly as on the VM: the same 1 ms tick moves the belt and the boxes and derives the encoder count. The PLC sees the simulated beams, so the rungs act on the box the simulated belt carries |
| Motor light | Real (GPIO 19) | The motor output, on or off. Lit means the belt motor is on. On/off, not PWM, so it gives one clean edge when it goes off |
| Gate servo | Real (GPIO 18) | 50 Hz PWM from QNX's `rpi_gpio` (the Pi 5's RP1 chip has hardware PWM on GPIO 18 and 19). If `rpi_gpio` refuses it, `servo_drive = pulse` and a lineplant thread times the pulses itself on a timer pulse |
| Arrival break-beam | Real (GPIO 22) | A hand through it starts one simulated box at the arrival beam. Breaks within `beam_holdoff_ms` (300 ms) of the last one count once, so one hand pass is one box. `echo box > /dev/plc` still works as a fallback (`plant/lineplant.c:209-251`) |
| Gate break-beam | Real (GPIO 23) | Logged as an event ("Real gate beam broken (logged only)"). It does not move the simulated box |
| Runtime terminated | Real pins | When the runtime's `/dev/plc` connection closes, the close handler latches safe, then writes the motor light off and the servo's closed pulse width itself, before it returns (`plant/lineplant.c:415-422`, `plant/pi_io.c:331-341`). SIGTERM does the same. `linekill` prints when the pins were written |

`cat /dev/plc` says which plant runs and shows the real beams on their own line; `/api/state` has them as `real_beams` ([hmi/CONTRACT.md](../hmi/CONTRACT.md)).

The messages are the ones in QNX's own header, `sys/rpi_gpio.h` from [qnx/Raspberry-Pi-Hardware-Component-Samples](https://github.com/qnx/Raspberry-Pi-Hardware-Component-Samples) (`common/system/gpio/`), used the way QNX's client library and samples there use them. `scripts/fetch-upstream.sh` fetches that folder at a pinned commit; it is not in this repo. A few things the header does not say are marked `[unverified]` in `plant/pi_io.c`, and `qnx/pi-check.sh` checks each on the first boot.

`plant = pi`, a physical belt with an encoder and a DRV8871 motor driver, is still in the code and in `config/line.conf`, but it is not being built and has not run.

## Bench wiring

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

## Bring-up

1. **Flash the QNX quick start image for the Pi 5** (`com.qnx.qnx800.quickstart.rpi5` in QNX Software Center) onto the card and boot. It answers as `qnxpi.local`; its user is `qnxuser`.
2. **SSH as root.** The scripts need root: lineplant attaches `/dev/plc`, and `qnx/deploy.sh` creates the `plc` user the runtime runs as. Log in as `qnxuser`, become root (`su`), and add your public key to root's `.ssh/authorized_keys` (folder mode 700, file 600). Then set `QNX_PI_USER=root` in `qnx/local.env`; the Pi's other settings and their defaults are in `qnx/local.env.example`. Not checked on the image yet: the root password, and whether its SSH server lets root in. The scripts keep the Pi's host key in `~/.ssh/known_hosts_qnxpi`.
3. **Wire it** as in the table, and **check the wiring:** `PLANT=bench qnx/pi-check.sh`. It asks before anything moves and says PASS, FAIL or SKIP for: `rpi_gpio` present, the motor light blinking, both beams reading clear and blocked, the servo sweeping, and, with the line running, a gate-beam break logged, an arrival-beam break starting a box, and the runtime terminated while the gate is out, with the motor light going off and the servo swinging back to closed. The encoder step is skipped. It ends with any `line.conf` changes it suggests.
4. **Deploy:** `QNX_BOARD=pi PLANT=bench qnx/deploy.sh`. It builds for aarch64le and writes `plant = bench` into the Pi's copy of `line.conf`; the repo's copy stays `sim`. The line lives in `/data/plc` (`QNX_PI_DIR`; not checked on the image yet).
5. **Set the servo's end points:** `PLANT=bench qnx/calibrate.sh`. Only the servo step: try pulse widths until the arm's closed (`servo_home_us`) and divert positions look right. The belt is simulated, so there is nothing else to measure.
6. **Run it:** `QNX_BOARD=pi qnx/line-up.sh start gate_time`, pass a hand through the arrival beam for each box, and watch `http://qnxpi.local:8080/`. `qnx/line-up.sh stop` leaves the pins safe.
7. **Run the demo:** `QNX_BOARD=pi PLANT=bench qnx/demo-pi.sh`. The same four beats and checks as `qnx/demo-sim.sh`. For each box the script waits for a hand through the arrival beam (Enter sends `box` instead; `BOX=cmd` always does). The termination beat reports both the time to the safe latch and the time the pins were written. `GATE_KILL=1` terminates the runtime while a box's gate is out, so the servo has to swing home. Each beat prints PASS or FAIL with its numbers.

To rehearse the bench path without a Pi: `DRY=1 PLANT=bench qnx/demo-pi.sh` builds lineplant and linekill with the Pi backend for x86_64, and runs them on the VM against `fake_rpi_gpio` (`qnx/tools/fake_rpi_gpio.c`), a stand-in for QNX's `rpi_gpio` that answers the same messages and logs every pin write. The script breaks the stand-in's beams itself. It is not QNX's `rpi_gpio` and not hardware: it checks our side of the messages and the bench logic, and its times are QEMU's. Two rehearsal runs, all beats passing, one of them terminating the runtime while the gate was out: [docs/evidence/bench-rehearsal-stand-in-2026-12-04.txt](evidence/bench-rehearsal-stand-in-2026-12-04.txt).

`build/bin/gpiotool` (aarch64le only) sets, reads, counts and sweeps single pins through `rpi_gpio` without lineplant, for when something does not respond and you need to know whether it is the wiring.

## Logic analyzer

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
