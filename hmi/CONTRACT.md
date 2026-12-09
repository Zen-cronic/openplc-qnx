# HMI data contract

The line HMI reads one JSON document. The QNX side (`hmi-server`, C, on the controller) serves it; the page in this folder renders it. Field names and enum values are fixed. A change to either side goes through this file first.

## Endpoints

| Method and path | Returns |
|---|---|
| `GET /api/state` | One snapshot, `Content-Type: application/json`. |
| `GET /api/events` | Server-Sent Events, `Content-Type: text/event-stream`. One `event: state` per change, at most 20 per second; `data:` is the same document as `/api/state` on one line. The first event is sent on connect. A `: ping` comment every 5 s keeps idle connections open. `retry: 1000`. |
| `GET /api/config` | Line geometry, for drawing (additive; see below). |
| `POST /api/command` | Operator buttons (additive). Body is one of `box`, `start`, `slowdown=1`, `slowdown=0`, plain or as `{"cmd":"start"}`. Answers `{"ok":true}`, or 400 `{"ok":false,"error":"unknown command"}`. `start` releases the outputs after a runtime restart; `slowdown=1` makes every box slow the belt halfway (the repeatable load for the miss); `box` places a box. |
| `POST /api/start` | Same as `POST /api/command` with `start` (additive). |
| `GET /<path>` | Static files from `hmi/`. `GET /` serves `hmi/index.html`. Types: `.html` `text/html`, `.css` `text/css`, `.js`/`.mjs` `text/javascript` (all `; charset=utf-8`), `.svg` `image/svg+xml`, `.ttf` `font/ttf`, `.woff2` `font/woff2`, `.woff` `font/woff`, `.otf` `font/otf`, `.png`, `.jpg`, `.ico`, `.json`. |

The server binds to the controller's address (the QEMU VM on the libvirt NAT for the simulated line, the Raspberry Pi 5 for the real belt). There is no auth and no CORS header: the page is served by the same server.

## `/api/state` payload

```json
{"t_ms":123456,"plc":{"state":"RUNNING","program":"gate_position","scan_period_us":10000,"last_scan_us":41,"overruns":0},"belt":{"running":true,"pos_mm":512.3,"speed_mm_s":80.0,"encoder_counts":20492},"sensors":{"arrival":false,"gate":true},"gate":{"cmd":"divert","fired_at_mm":498.0},"boxes":[{"id":7,"pos_mm":503.1,"result":"diverted"}],"supervisor":{"state":"OK","restarts":1,"last_event":"runtime restarted"},"events":[{"t_ms":123400,"text":"Box 7 diverted at 498 mm"}]}
```

| Field | Type | Meaning |
|---|---|---|
| `t_ms` | integer | Controller monotonic clock in ms (time since boot, not wall time). Use differences only. |
| `plc.state` | enum | `STOPPED`, `RUNNING`, `TRANSITIONING`, `FAULT`. `FAULT` = the runtime process is dead or its scan stopped (watchdog). `TRANSITIONING` = loading a program, or being restarted by the supervisor. |
| `plc.program` | string | Name of the loaded ladder program, e.g. `gate_time` or `gate_position`. Empty string when none is loaded. |
| `plc.scan_period_us` | integer | Measured scan period (µs), averaged over recent scans. 0 when not running. |
| `plc.last_scan_us` | integer | Time the last scan spent between reading inputs and writing outputs (µs). |
| `plc.overruns` | integer | Late scans: scans that started more than 1.5 times the scan period after the one before, counted by the runtime's conveyor plugin since the program started. |
| `belt.running` | boolean | Motor run output as the belt sees it (after the supervisor's safe override). |
| `belt.pos_mm` | number | Belt travel since start, from the encoder (mm, one decimal). |
| `belt.speed_mm_s` | number | Belt speed from the encoder (mm/s, one decimal). |
| `belt.encoder_counts` | integer | Raw encoder count (unsigned 32-bit, wraps). |
| `sensors.arrival` | boolean | Arrival break-beam is blocked. |
| `sensors.gate` | boolean | Gate break-beam is blocked. |
| `real_beams.arrival`, `real_beams.gate` | boolean | Additive. `plant = bench` only: the Pi's real break-beams are blocked (a hand). `false` on the other plants. The PLC and `sensors` see the simulated beams. |
| `real_beams.arrival_breaks` | integer | Additive. `plant = bench`: real arrival-beam breaks that started a simulated box, one per hand pass (breaks within `beam_holdoff_ms`, 300 ms, of the last count once). `0` on the other plants. |
| `real_beams.gate_breaks` | integer | Additive. `plant = bench`: real gate-beam breaks, logged only (they move no box). `0` on the other plants. |
| `gate.cmd` | enum | `home` or `divert`: the gate servo command as the gate sees it. The screens show `home` as "Closed" and `divert` as "Open". |
| `gate.fired_at_mm` | number or null | Where the box being handled was (mm past the arrival beam) when the gate last went to `divert`, measured with the encoder: the gate position minus the belt travel between the gate command and that box breaking the gate beam. It updates when both edges are known, so for an early fire it appears when the box reaches the gate beam. `null` until the first measurement. |
| `boxes[]` | array | Boxes on the belt plus the most recent finished ones, oldest first, at most 8. |
| `boxes[].id` | integer | Box number, counting from 1 since the plant started. |
| `boxes[].pos_mm` | number | Leading edge, mm past the arrival beam. A diverted box keeps the position where it left the belt. |
| `boxes[].fired_at_mm` | number or null | Additive. This box's own encoder-measured gate opening (same meaning as `gate.fired_at_mm`); `null` until the gate fired for it and it reached the gate beam, and stays `null` for a box that `passed`. |
| `boxes[].program` | string | Additive. The PLC program that fired the gate for this box; before a fire (and for a box that `passed`), the program running when the box was placed. |
| `boxes[].lane` | enum | Additive. Where the box is: `belt` (on the belt, moving with it), `chute` (the gate pushed it off; `pos_mm` stays where it left the belt) or `off_end` (it ran off the belt end, `pos_mm` just past `belt_len_mm`). From lineplant's `on_belt` and `result`. |
| `boxes[].result` | enum | `pending` (still before or in the gate window), `diverted` (the gate was in `divert` while the box was in the window), `missed` (the gate fired for this box but not while it was in the window), `passed` (it went through with no gate fire). |
| `supervisor.state` | enum | `OK` (runtime up and scanning), `SAFE_STATE` (runtime dead or stalled; motor off and gate closed are being forced), `RESTARTING` (spawning the runtime, waiting for its first scan). |
| `supervisor.restarts` | integer | Runtime restarts since the supervisor started. |
| `supervisor.last_event` | string | Last supervisor action, plain text. |
| `events[]` | array | Recent line events, oldest first, at most 12. Each is `{t_ms, text}`, `t_ms` on the same clock as the top-level `t_ms`. |

Numbers are plain JSON numbers; no field is ever missing. Booleans are `true`/`false`.

While the PLC runs, `plc.last_scan_us` and the belt fields change every scan, so `/api/events` runs at its 20 per second cap; when nothing changes it sends only the ping.

## `/api/config` (additive)

Static per run; read once on page load. Values come from `config/line.conf`.

```json
{"sensor_to_gate_mm":300.0,"divert_window_mm":20.0,"box_len_mm":40.0,"belt_len_mm":530.0,"mm_per_count":0.1,"nominal_speed_mm_s":200.0,"box_start_mm":-20.0,"infeed_mm":100.0,"plant":"sim","gate_swing_ms":0.0}
```

Additive fields: `gate_swing_ms` is the time lineplant allows from the divert command until the paddle is in the box path (`gate_swing_ms` in `config/line.conf`; 0 in the simulation, where the gate acts at once). `box_start_mm` is where a new box's leading edge is placed, mm past the arrival beam (negative = before it). `infeed_mm` is the belt length before the arrival beam, for drawing (`infeed_mm` in `config/line.conf`; 100 until the conveyor is measured).

`plant` is `"sim"` for the simulated conveyor, `"bench"` for the Raspberry Pi 5 bench rig and `"pi"` for the Raspberry Pi 5 driving a real belt (written, not being built). With `"bench"` the belt, the encoder and the boxes are still simulated (on the Pi), so the screen is still a simulated line; the motor light (an LED standing in for the motor), the gate servo and both break-beams are real. A hand through the real arrival beam starts one simulated box at the arrival beam (`real_beams.arrival_breaks` counts them), and `POST /api/command` with `box` still works. With `"pi"`, boxes are real: `box` is refused (400), and a box appears in `boxes[]` when it blocks the arrival beam, tracked from there by the encoder. The page labels the screen by it: "Simulated line" for `sim`, "Simulated belt, real outputs" for `bench`, no label for `pi`. No other field changes.

Page hooks (no visible change): `#screen[data-plant]` is the `plant` value; `#screen[data-gate]` is `open` while `gate.cmd` is `divert`, else `closed`; `#screen[data-boxes-spawned]` and `#screen[data-gate-breaks]` mirror `real_beams.arrival_breaks` and `real_beams.gate_breaks`.

Positions in `/api/state` use the same frame: the arrival beam is at 0 mm, the gate at `sensor_to_gate_mm`, and a box is diverted if the gate is in `divert` while the box's leading edge is between `sensor_to_gate_mm` and `sensor_to_gate_mm + divert_window_mm`.

## What the demo shows on this contract

1. `plc.program` = `gate_time`, the belt slows halfway, `gate.fired_at_mm` ≈ 225 with the gate at 300: the box ends `missed`.
2. `plc.state` goes `RUNNING` → `STOPPED` → `TRANSITIONING` → `RUNNING` with `plc.program` changing to `gate_position`; the next box ends `diverted` with `fired_at_mm` ≈ 300.
3. The runtime is killed: `plc.state` = `FAULT`, `supervisor.state` = `SAFE_STATE`, `belt.running` = false, `gate.cmd` = `home`.
4. Restart: `supervisor.state` `RESTARTING` → `OK`, `supervisor.restarts` + 1.

## Behaviour notes

1. **Start.** `POST /api/start` (or `POST /api/command` with `start`). After a restart the belt waits for Start by default; `resume_after_restart = auto` in `config/line.conf` is the one switch that makes it resume by itself. While it waits: `plc.state` = `RUNNING`, `belt.running` = false, `supervisor.state` = `SAFE_STATE` (not `OK`), `supervisor.last_event` = `runtime restarted; outputs held until Start`. The page enables its Start button on that, not on `supervisor.state` = `OK`.
2. **Program switch.** Only from the host: `qnx/load-program.sh <program>` (the demo script calls it). It compiles the Editor project on the host, so there is no controller endpoint.
3. **Belt during a switch.** The belt keeps moving. `qnx/load-program.sh` asks lineplant to hold the outputs at their last values before it stops the runtime, so `belt.running` stays true through the swap while `plc.state` goes `STOPPED` (or `TRANSITIONING`) and back to `RUNNING`, about 0.6 s. The event log gets "Program changed. Scan paused N ms, outputs held, belt kept moving." If the swap fails or takes longer than 3 s, the outputs go safe: "Program change took too long. Outputs safe." or "Program change interrupted. Outputs safe." `HOLD=0` gives OpenPLC's own STOP behaviour (belt off for the swap). Copy may say "the belt keeps moving"; it must not say the scan keeps running.
4. **Slowdown.** Set through the plant: `POST /api/command` with `slowdown=1` or `slowdown=0` (or `echo slowdown=1 > /dev/plc`). `qnx/demo-sim.sh` sets it before beat 1. The page may offer the control; it is optional.
5. **Infeed.** `/api/config` carries `infeed_mm` (100, a placeholder until measured) and `box_start_mm` (-20: boxes appear just before the arrival beam).
6. **Event wording.** Box results use this wording, with the run's own measured number: "Box 1 missed. Gate opened 75 mm early." and "Box 2 diverted. Gate on target (+2 mm)." Program events keep the program id that OpenPLC loaded ("PLC running program gate_time"), because that is what the runtime reports; the page maps ids to "Gate on timer" / "Gate on encoder".
7. **Per-box fields.** `boxes[].fired_at_mm` and `boxes[].program`, both additive.
8. **MIME types.** `.html` `text/html; charset=utf-8`, `.css` `text/css; charset=utf-8`, `.js` `text/javascript; charset=utf-8`, `.ttf` `font/ttf` (also `.woff2` `font/woff2`, `.woff` `font/woff`, `.otf` `font/otf`, `.svg` `image/svg+xml`). Static files are sent with `Cache-Control: no-cache`.
9. **Kill events.** On a runtime kill, lineplant makes the outputs safe first, then the supervisor reacts. Events in order: "Runtime's link to /dev/plc closed (pid N). Motor off, gate closed.", "Outputs held safe until Start.", "Runtime stopped (signal 9). Motor off, gate closed." (recordings made before 2026-12-09 say "gate home", which the screens show as "gate closed"), then "Runtime restarted (restart N)." `supervisor.state` goes `SAFE_STATE`; `supervisor.last_event` can also read `runtime closed its I/O link: outputs safe`.

## 3D plant view

`plant3d.html` shows the same line as a 3D scene: belt, boxes, gate paddle, motor light and the two beams, what happened and what comes next, and the rung that opens the gate. It is a second page beside the operator screen and has no Start button. It reads the same endpoints as the operator screen and nothing else: `GET /api/config` once, then `GET /api/state` and the `GET /api/events` stream. three.js 0.187.0 is vendored in `vendor/three/` (`SOURCE.md` there) and loaded through an import map; there is no build step.

On the controller: `http://<target>:8080/plant3d.html` (on the VM `http://192.168.122.118:8080/plant3d.html`; the same server and port as the operator screen, nothing new is opened). Locally, `python3 -m http.server 5391 --bind 127.0.0.1` in `hmi/` and `http://127.0.0.1:5391/plant3d.html` plays the scripted run in `mock.js`. The URL options are the operator screen's (`?live=1`, `?mock=1`, `?t=`, `?pause=1`, `?rate=`, `?plant=`) plus these:

| Option | Effect |
|---|---|
| `?example=running`, `terminated`, `waiting`, `all` | Holds the recorded VM payloads below (`examples/plant3d-<name>.json`). |
| `?replay=stop-and-start` | Plays a recording of the controller's event stream from `recordings/<name>.json`, again and again. The page then says "Recording from" and the date. `?t=`, `?pause=1` and `?rate=` work on it. |
| `?view=outputs` | Opens in the close view of the gate and the motor. The two buttons change the view. |
| `?camera=follow` | After a stop the camera moves in on the gate and the motor, and goes back once the next box has passed the gate. Off by default and with reduced motion. |
| `?finish=b`, `?finish=c` | Other machine finishes. The default, `a`, is anodized aluminium with a black belt and a blue grey motor, picked for now. `b` has a green belt, `c` a painted light grey frame and a yellow paddle. Every finish and the reason for it is in `plant3d-palette.js`. `b` and `c` go once the pick is final. |
| `?samples=N` | Light samples per moving frame (default 6). Without it the page goes down to 4 on a slower graphics chip. |
| `?film=1` | For rendering a film frame by frame: no buttons and no recording line, and the page only moves when `plant3d.step(ms)` is called. Say in the film or its notes that it is a recording. |

### The rule: the plant moves the scene

Every moving part is set from the state documents. The page plays them on the controller's clock (`t_ms`), about 90 ms behind the newest one, so the next document has usually arrived and a position can move from one reported value to the next. It must never run past the newest document: no extrapolation from `speed_mm_s`, no free-running belt or roller animation, no timed ramp. With no newer document, everything stays where it is. So when the runtime is terminated, the belt, the boxes and the motor light stop where lineplant stopped them.

Two moves are drawn after the state has changed, toward a value the state already has:

- The paddle swings to the commanded side in 90 ms, or in `gate_swing_ms` if that is longer. The "Open" and "Closed" label changes at once.
- A box whose `lane` became `chute` or `off_end` slides to a free place there, in up to 0.6 s. The words change at once, and the box turns dark as it leaves the belt.

With reduced motion both jump to the end. Nothing else may move without a state value behind it. The camera is the viewer's, not the line's.

### The words and the rung

The times in the panel ("0.0 s", "1.7 s") are differences between `events[].t_ms`, counted from the stop. They come from "Runtime's link to /dev/plc closed" (or "Runtime stopped"), "Runtime restarted. Outputs held safe until Start." and "Start pressed". "Motor off, gate closed" is read from `belt.running` and `gate.cmd`.

The rung strip shows the rung that sets the gate output in the running program: `Tracking`, `AtGate`, `Gate` for `gate_position` and `Tracking`, `DelayT` (1.5 s), `Gate` for `gate_time`, with the names and the order in `editor-projects/`. `/api/state` has no contact values, so the strip is lit only when the outputs prove it: `plc.state` is `RUNNING`, nothing holds the outputs, and `gate.cmd` is `divert`. Then every contact on that rung is on. At any other time the whole rung is drawn unlit, which does not mean that every contact is off. After a stop the state names no program: the panel says "No program running" and keeps the last reported program's rung in view, unlit.

### Fields the 3D view reads

Every field below is already in `/api/state` or `/api/config`. `boxes[].lane` and `gate_swing_ms` are new and additive; no existing field changed.

| What it moves | Field | Unit and range | Where it comes from |
|---|---|---|---|
| Belt surface marks, rollers | `belt.pos_mm` | mm of belt travel since lineplant started, one decimal, only increases | lineplant tick, `plant/lineplant.c:127` (sim and bench); on a real belt (`plant = pi`) from the encoder. Sent by `hmi-server/hmi_server.c:79` |
| Motor light | `belt.running` | `true` while the motor output is on | the output the plant applied after the supervisor's override, `plant/lineplant.c:294`; cleared by the safe latch, `include/line.h:229` |
| Each box | `boxes[].id` | integer from 1, unique per lineplant run | `plant/lineplant.c:77`, sent at `hmi-server/hmi_server.c:96-98` |
| | `boxes[].pos_mm` | mm, leading edge past the arrival beam; starts at `box_start_mm` (-20) | `plant/lineplant.c:133`; frozen once the box leaves the belt (`:346`, `:363`) |
| | `boxes[].lane` | `belt`, `chute`, `off_end` | `hmi-server/hmi_server.c:96` from `on_belt` (`plant/lineplant.c:346`, `:363`) and `result` |
| | `boxes[].result` | `pending`, `diverted`, `missed`, `passed` | `plant/lineplant.c:343-359` |
| Gate paddle | `gate.cmd` | `divert` (across the belt) or `home` (clear) | the gate output after the override, `plant/lineplant.c:295`; cleared by the safe latch, `include/line.h:230`. Sent at `hmi-server/hmi_server.c:85-87` |
| | `gate_swing_ms` (config) | ms, 0 in the simulation | `config/line.conf`, sent at `hmi-server/hmi_server.c:218`; lineplant's own model at `plant/lineplant.c:301` |
| Arrival beam | `sensors.arrival` | `true` while a box blocks it | `plant/lineplant.c:139` (the simulated beam the PLC sees) |
| Gate beam | `sensors.gate` | `true` while a box blocks it | `plant/lineplant.c:140` |
| Real beams (bench only) | `real_beams.arrival`, `real_beams.gate` | `true` while a hand blocks the Pi's real beam; `false` on `sim` | `plant/lineplant.c:247` |
| Runtime state | `plc.state` | `RUNNING`, `STOPPED`, `TRANSITIONING`, `FAULT` | the runtime's report, `plant/lineplant.c:503`; `FAULT` from the close handler, `plant/lineplant.c:445`, or when the pid is gone, `hmi-server/hmi_server.c:70` |
| Outputs held safe | `supervisor.state`, `supervisor.last_event` | `OK`, `SAFE_STATE`, `RESTARTING`; free text | `supervisor/linesup.c:122` and the lines around it; `hmi-server/hmi_server.c:100-101` |
| Simulated or real | `plant` (config) | `sim`, `bench`, `pi` | `config/line.conf`, `hmi-server/hmi_server.c:218` |
| Geometry | `sensor_to_gate_mm`, `divert_window_mm`, `box_len_mm`, `belt_len_mm`, `infeed_mm`, `box_start_mm` (config) | mm | `config/line.conf` |

The moment, as on the operator screen (`#plant3d[data-state]`): `waiting-start` when `supervisor.state` is `SAFE_STATE`, `plc.state` is `RUNNING`, `belt.running` is false and `supervisor.last_event` says "until Start"; `safe-state` when `supervisor.state` is `SAFE_STATE` or `plc.state` is `FAULT`; then `restarting`, `switching` (`TRANSITIONING`), `stopped`, `running`; `stale` after `staleAfterS` (3 s) with no update; `connecting` before the first.

Update rate: the server sends a state event when the document changes, at most 20 a second (`hmi-server/hmi_server.c:142`), and at least once a second (`:135`). The plant itself moves every 1 ms (`plant/lineplant.c:377`), and the page plays about 90 ms behind the newest document, so a 3D frame shows the belt up to about 150 ms (30 mm at 200 mm/s) behind the plant. `t_ms` is the controller's clock; use differences only.

Do not drive motion from `belt.speed_mm_s`. It is an estimate over the last 100 plant ticks (`plant/lineplant.c:320`): it decays for 100 ms after a stop (133.3 in the terminated example below, with the belt already stopped), and on the QEMU VM it reads high when ticks run late (262.6 and 346.5 against a nominal 200 in this run). `pos_mm` is the plant's own position.

Page hooks (no visible change), on `#plant3d`: `data-state`, `data-link` (`live`, `stale`, `connecting`), `data-plant`, `data-gate` (`open` or `closed`), `data-motor` (`on` or `off`), `data-arrival` and `data-gate-beam` (`blocked` or `clear`), `data-boxes-on-belt`, `data-frames` (state documents received), `data-level` (`none`, `alarm`, `info`, `warn`, `stale`: the panel's colour), `data-view` (`line` or `outputs`), `data-layout` (`full`, `half` up to about 1100x620, `tall`), `data-clean` (`1` once a still picture has finished sharpening) and `data-no3d` (no WebGL: the words, the part values and the rung still follow the line). On `#rung`: `data-program` (the rung drawn) and `data-power` (`on` or `off`). Test ids: `plant3d`, `plant-label`, `recording`, `status`. The label is the operator screen's: "Simulated line" for `sim`, "Simulated belt, real outputs" for `bench`, none for `pi`. Keep it visible.

### Recordings

`recordings/stop-and-start.json` is one unbroken recording of `/api/events` from the QEMU VM: box 1 is diverted, box 2 is placed, the runtime is terminated before box 2 reaches the arrival beam, the runtime comes back, Start is pressed and box 2 is diverted. `events` holds every state document as it was sent and `arrived_ms` when it arrived. The head of the file has the date, the commit, the target, the config, the `linekill` output and the belt speed measured from `pos_mm` and `t_ms`.

To make it again: on the target, set `box_start_mm = -60` in `config/line.conf` (so box 2 is on the belt for 0.2 s before the stop, the default is -20), then `qnx/line-up.sh start gate_position` and `hmi/recordings/record.py stop-and-start`. The next `qnx/deploy.sh` puts the default config back.

### Example payloads (QEMU VM, 2026-12-04)

Recorded from the simulated line on the QEMU VM at 17:28 EST with this page open, program `gate_position`: box 1 placed and diverted, box 2 placed, then `bin/linekill --brief` (outputs latched safe 0.871 ms after the runtime was terminated, by lineplant's close handler), then the supervisor's restart. The same files are in `examples/`. The config for all three:

```json
{"sensor_to_gate_mm":300,"divert_window_mm":20,"box_len_mm":40,"belt_len_mm":530,"mm_per_count":0.1,"nominal_speed_mm_s":200,"box_start_mm":-20,"infeed_mm":100,"plant":"sim","gate_swing_ms":0}
```

**Line running.** Belt moving, box 1 in the chute, box 2 on the belt at 121 mm, gate closed again after its 200 ms hold, motor light on.

```json
{"t_ms":22816441,"plc":{"state":"RUNNING","program":"gate_position","scan_period_us":9993,"last_scan_us":25,"overruns":0},"belt":{"running":true,"pos_mm":1532.8,"speed_mm_s":262.6,"encoder_counts":15328},"sensors":{"arrival":false,"gate":false},"real_beams":{"arrival":false,"gate":false,"arrival_breaks":0,"gate_breaks":0},"gate":{"cmd":"home","fired_at_mm":301},"boxes":[{"id":1,"pos_mm":301,"result":"diverted","fired_at_mm":301,"program":"gate_position","lane":"chute"},{"id":2,"pos_mm":121.1,"result":"pending","fired_at_mm":null,"program":"gate_position","lane":"belt"}],"supervisor":{"state":"OK","restarts":0,"last_event":"outputs released"},"events":[{"t_ms":22808249,"text":"Line up: gate at 300 mm, belt 200 mm/s, 0.100 mm/count"},{"t_ms":22808756,"text":"Watching the runtime (watchdog 50 ms, after a restart: wait for Start)"},{"t_ms":22808770,"text":"PLC TRANSITIONING"},{"t_ms":22808772,"text":"Runtime's link to /dev/plc closed (pid 186511384). Motor off, gate home."},{"t_ms":22808772,"text":"PLC TRANSITIONING"},{"t_ms":22808773,"text":"PLC running program gate_position"},{"t_ms":22808776,"text":"Outputs released. Line running."},{"t_ms":22813831,"text":"Box 1 placed on the belt"},{"t_ms":22815435,"text":"Gate opened for box 1"},{"t_ms":22815435,"text":"Box 1 diverted. Gate on target (+1 mm)."},{"t_ms":22815736,"text":"Box 2 placed on the belt"}]}
```

**Runtime terminated, outputs safe.** About 60 ms after the termination: `plc.state` `FAULT`, `supervisor.state` `SAFE_STATE`, `belt.running` false, `gate.cmd` `home`. Box 2 stopped at 211.8 mm and the belt at 1623.6 mm; they stay there.

```json
{"t_ms":22816960,"plc":{"state":"FAULT","program":"","scan_period_us":0,"last_scan_us":27,"overruns":0},"belt":{"running":false,"pos_mm":1623.6,"speed_mm_s":133.3,"encoder_counts":16236},"sensors":{"arrival":false,"gate":false},"real_beams":{"arrival":false,"gate":false,"arrival_breaks":0,"gate_breaks":0},"gate":{"cmd":"home","fired_at_mm":301},"boxes":[{"id":1,"pos_mm":301,"result":"diverted","fired_at_mm":301,"program":"gate_position","lane":"chute"},{"id":2,"pos_mm":211.8,"result":"pending","fired_at_mm":null,"program":"gate_position","lane":"belt"}],"supervisor":{"state":"SAFE_STATE","restarts":0,"last_event":"runtime stopped: outputs safe"},"events":[{"t_ms":22808770,"text":"PLC TRANSITIONING"},{"t_ms":22808772,"text":"Runtime's link to /dev/plc closed (pid 186511384). Motor off, gate home."},{"t_ms":22808772,"text":"PLC TRANSITIONING"},{"t_ms":22808773,"text":"PLC running program gate_position"},{"t_ms":22808776,"text":"Outputs released. Line running."},{"t_ms":22813831,"text":"Box 1 placed on the belt"},{"t_ms":22815435,"text":"Gate opened for box 1"},{"t_ms":22815435,"text":"Box 1 diverted. Gate on target (+1 mm)."},{"t_ms":22815736,"text":"Box 2 placed on the belt"},{"t_ms":22816894,"text":"Runtime's link to /dev/plc closed (pid 186511384). Motor off, gate home."},{"t_ms":22816896,"text":"Outputs held safe until Start."},{"t_ms":22816900,"text":"Runtime stopped (signal 9). Motor off, gate home."}]}
```

**Waiting for Start.** The runtime is back (`plc.state` `RUNNING`, `supervisor.restarts` 1) and the outputs are held: `belt.running` false, belt and box 2 where they stopped. After Start the belt moves again.

```json
{"t_ms":22819040,"plc":{"state":"RUNNING","program":"gate_position","scan_period_us":10151,"last_scan_us":63,"overruns":0},"belt":{"running":false,"pos_mm":1623.6,"speed_mm_s":0,"encoder_counts":16236},"sensors":{"arrival":false,"gate":false},"real_beams":{"arrival":false,"gate":false,"arrival_breaks":0,"gate_breaks":0},"gate":{"cmd":"home","fired_at_mm":301},"boxes":[{"id":1,"pos_mm":301,"result":"diverted","fired_at_mm":301,"program":"gate_position","lane":"chute"},{"id":2,"pos_mm":211.8,"result":"pending","fired_at_mm":null,"program":"gate_position","lane":"belt"}],"supervisor":{"state":"SAFE_STATE","restarts":1,"last_event":"runtime restarted; outputs held until Start"},"events":[{"t_ms":22813831,"text":"Box 1 placed on the belt"},{"t_ms":22815435,"text":"Gate opened for box 1"},{"t_ms":22815435,"text":"Box 1 diverted. Gate on target (+1 mm)."},{"t_ms":22815736,"text":"Box 2 placed on the belt"},{"t_ms":22816894,"text":"Runtime's link to /dev/plc closed (pid 186511384). Motor off, gate home."},{"t_ms":22816896,"text":"Outputs held safe until Start."},{"t_ms":22816900,"text":"Runtime stopped (signal 9). Motor off, gate home."},{"t_ms":22818579,"text":"Runtime restarted (restart 1)."},{"t_ms":22818600,"text":"PLC TRANSITIONING"},{"t_ms":22818603,"text":"PLC TRANSITIONING"},{"t_ms":22818604,"text":"PLC running program gate_position"},{"t_ms":22818608,"text":"Runtime restarted. Outputs held safe until Start."}]}
```

Event texts are the plant's own words (for example "Runtime stopped (signal 9)"). A page that shows them maps them the way the operator screen does (`app.js`, `plain()`: "Runtime terminated").

One behaviour to expect after Start: box 2 crossed the arrival beam under the terminated runtime, so the restarted `gate_position` program never saw it arrive and does not fire for it; it ends `passed`. That is the program's own logic, not a gap in the view.
