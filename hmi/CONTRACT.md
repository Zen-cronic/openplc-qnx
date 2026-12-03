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

The server binds to the controller's address (the QEMU VM on the libvirt NAT during simulation, the Pi on the bench later). There is no auth and no CORS header: the page is served by the same server.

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
| `plc.overruns` | integer | Scans that started more than 50% late, since the runtime started. |
| `belt.running` | boolean | Motor run output as the belt sees it (after the supervisor's safe override). |
| `belt.pos_mm` | number | Belt travel since start, from the encoder (mm, one decimal). |
| `belt.speed_mm_s` | number | Belt speed from the encoder (mm/s, one decimal). |
| `belt.encoder_counts` | integer | Raw encoder count (unsigned 32-bit, wraps). |
| `sensors.arrival` | boolean | Arrival break-beam is blocked. |
| `sensors.gate` | boolean | Gate break-beam is blocked. |
| `gate.cmd` | enum | `home` or `divert`: the gate servo command as the gate sees it. |
| `gate.fired_at_mm` | number or null | Where the box being handled was (mm past the arrival beam) when the gate last went to `divert`, measured with the encoder: the gate position minus the belt travel between the gate command and that box breaking the gate beam. It updates when both edges are known, so for an early fire it appears when the box reaches the gate beam. `null` until the first measurement. |
| `boxes[]` | array | Boxes on the belt plus the most recent finished ones, oldest first, at most 8. |
| `boxes[].id` | integer | Box number, counting from 1 since the plant started. |
| `boxes[].pos_mm` | number | Leading edge, mm past the arrival beam. A diverted box keeps the position where it left the belt. |
| `boxes[].fired_at_mm` | number or null | Additive. This box's own encoder-measured gate opening (same meaning as `gate.fired_at_mm`); `null` until the gate fired for it and it reached the gate beam, and stays `null` for a box that `passed`. |
| `boxes[].result` | enum | `pending` (still before or in the gate window), `diverted` (the gate was in `divert` while the box was in the window), `missed` (the gate fired for this box but not while it was in the window), `passed` (it went through with no gate fire). |
| `supervisor.state` | enum | `OK` (runtime up and scanning), `SAFE_STATE` (runtime dead or stalled; motor off and gate home are being forced), `RESTARTING` (spawning the runtime, waiting for its first scan). |
| `supervisor.restarts` | integer | Runtime restarts since the supervisor started. |
| `supervisor.last_event` | string | Last supervisor action, plain text. |
| `events[]` | array | Recent line events, oldest first, at most 12. Each is `{t_ms, text}`, `t_ms` on the same clock as the top-level `t_ms`. |

Numbers are plain JSON numbers; no field is ever missing. Booleans are `true`/`false`.

While the PLC runs, `plc.last_scan_us` and the belt fields change every scan, so `/api/events` runs at its 20 per second cap; when nothing changes it sends only the ping.

## `/api/config` (additive)

Static per run; read once on page load. Values come from `config/line.conf`.

```json
{"sensor_to_gate_mm":300.0,"divert_window_mm":20.0,"box_len_mm":40.0,"belt_len_mm":600.0,"mm_per_count":0.1,"nominal_speed_mm_s":200.0,"box_start_mm":-20.0}
```

`box_start_mm` (additive): where a new box's leading edge is placed, mm past the arrival beam (negative = before it). The belt drawn before the arrival beam is the page's choice; the plant only needs `box_start_mm`.

Positions in `/api/state` use the same frame: the arrival beam is at 0 mm, the gate at `sensor_to_gate_mm`, and a box is diverted if the gate is in `divert` while the box's leading edge is between `sensor_to_gate_mm` and `sensor_to_gate_mm + divert_window_mm`.

## What the demo shows on this contract

1. `plc.program` = `gate_time`, the belt slows halfway, `gate.fired_at_mm` ≈ 225 with the gate at 300: the box ends `missed`.
2. `plc.state` goes `RUNNING` → `STOPPED` → `TRANSITIONING` → `RUNNING` with `plc.program` changing to `gate_position`; the next box ends `diverted` with `fired_at_mm` ≈ 300.
3. The runtime is killed: `plc.state` = `FAULT`, `supervisor.state` = `SAFE_STATE`, `belt.running` = false, `gate.cmd` = `home`.
4. Restart: `supervisor.state` `RESTARTING` → `OK`, `supervisor.restarts` + 1.

## Answers to the page's open questions (controller side, 2026-12-02)

1. Start: `POST /api/start` (or `/api/command` with `start`). After a restart the supervisor holds the outputs, so the right moment for the button is `plc.state` = `RUNNING`, `belt.running` = false and `supervisor.state` = `SAFE_STATE` with `last_event` = `runtime restarted; outputs held until Start`. `supervisor.state` is not `OK` while held. With `resume_after_restart = auto` in `config/line.conf` it never waits.
2. Program switch: made from the host with `qnx/load-program.sh <program>` (it builds the module, so it cannot run on the controller). No HMI endpoint.
3. During a switch the belt stops. OpenPLC's STOP forces every output to 0, so `belt.running` goes false about 0.5 s before `plc.state` reads `STOPPED`, and comes back with the new program. Measured on the simulator: motor off for about 0.6 s, belt back at full speed about 0.15 s after `RUNNING`. Do not say "the belt kept running".
4. Slowdown: `POST /api/command` with `slowdown=1` or `slowdown=0`. `qnx/demo-sim.sh` sets it before beat 1. The page may offer it.
5. Infeed: see `box_start_mm` in `/api/config`.
6. Event wording already reads "Box 2 missed. Gate opened 75 mm early." and "Box 3 diverted. Gate on target (+2 mm)." The number is the run's own measurement.
7. `boxes[].fired_at_mm` added. Per-box `program` is not available yet; the event "PLC running program X" marks each switch.
8. Types listed under Endpoints.
