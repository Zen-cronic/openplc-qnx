# Line HMI

The operator screen for conveyor 1. It shows the belt to scale, where the gate opened for each box, the PLC state and program, scan timing, the supervisor and the event log. Plain HTML, CSS and JavaScript with no build step. The data contract is in [CONTRACT.md](./CONTRACT.md).

## Run it

On the controller, `hmi-server` serves this folder and the `/api/*` endpoints from the same address.

To work on the page without the controller, serve the folder and open it on localhost. It then plays a recorded-style run from `mock.js`:

```sh
cd hmi
python3 -m http.server 5391 --bind 127.0.0.1
# open http://127.0.0.1:5391/
```

## URL options

Options work in the query string (`?scan=ontime`) or the hash (`#scan=ontime`). Both work against `hmi-server` too.

| Option | Effect |
|---|---|
| `?mock=1` | Play the simulated run anywhere. Localhost plays it by default. |
| `?live=1` | Use the real endpoints even on localhost. |
| `?t=<s>` | Start the simulated run at that second. |
| `?pause=1` | Hold the simulated run at `t`. |
| `?rate=<n>` | Play faster or slower. |
| `?hold=1` | After the restart, wait for the Start button instead of pressing it after 3 s. |
| `?scan=number` or `?scan=ontime` | Scan panel shows the scan period and last scan time, or only "On time". The default is `scanDisplay` in `config.js`. |
| `?layout=full`, `compact` or `stacked` | Force a layout. By default the page picks one from the window size: `compact` below 1280 px wide in landscape (the half-width layout at 960×540), `stacked` on narrow portrait screens. |
| `?lang=fr` | Show the page in Canadian French (fr-CA). Works on this screen and on the floor view (`shopfloor.html`). |
| `?theme=cabinet`, `dark` or `print` | Colour theme. `cabinet` is the default. |
| `?plant=sim`, `bench` or `pi` | Replay only: which "simulated" label to show (default `sim`). Live, the label follows `plant` in `GET /api/config`. |

Simulated run, in seconds: box 1 misses at 3.05, program switch 5.0 to 5.6 (scan paused, outputs held, belt keeps moving), box 2 diverted at 9.35 (+5 mm), runtime killed at 12.0, restart at 15.0, outputs held for Start 16.2 to 19.2, box 3 diverted at 20.75 (+10 mm).

A program change pauses the scan for well under a second, too short to read. After it ends, the banner on both screens keeps "Program changed. Belt kept moving." for 3 s, in the past tense because the change is over (or "Program changed. Belt stopped." if the belt was seen to stop). A newer box result or any other state ends the note sooner. A box missed under the old program does not come back to the banner after the change.

## Stable selectors

These hooks stay fixed for tests and screenshots.

`#screen` carries the current moment in `data-state`:

| `data-state` | When |
|---|---|
| `missed` | A box missed the gate, for 8 s after the result |
| `diverted` | A box went into the chute, for 8 s after the result |
| `stopped` | `plc.state` is `STOPPED` with the supervisor OK |
| `switching` | `plc.state` is `TRANSITIONING` with the supervisor OK (loading a program) |
| `safe-state` | Supervisor `SAFE_STATE`, or `plc.state` `FAULT` |
| `restarting` | Supervisor `RESTARTING` |
| `waiting-start` | Runtime back, belt stopped, Start enabled |
| `restarted` | For 10 s after `supervisor.restarts` goes up |
| `running` | None of the above |

It also carries `data-plc`, `data-supervisor`, `data-program` (program id), `data-plant` (`sim`, `bench` or `pi`, from `GET /api/config`), `data-layout`, `data-scan` and `data-link` (`live`, `stale` or `connecting`).

Test ids: `screen`, `alarm`, `start`, `belt`, `gate`, `verdict` (with `data-result`), `plc-state`, `program`, `scan`, `supervisor`, `restarts`, `events`, `recent`, `plant-label`.

The screen says when the line on it is simulated. With `plant` `sim` the title band carries the label "Simulated line". With `bench` (the Pi bench rig: simulated belt and boxes, real motor light, gate servo and beams) it reads "Simulated belt, real outputs". With `pi` there is no label. The compact layout hides the title band, so there the same label sits in the top right corner of the conveyor drawing. In the replay, `?plant=sim|bench|pi` picks the label (default `sim`).

Example: `await page.waitForSelector('#screen[data-state="safe-state"]')`.

## Files

- `index.html`, `styles.css`, `app.js`: the page.
- `i18n.js`: the French words (see [French](#french)).
- `config.js`: line geometry, replaced by `GET /api/config` in live mode (gate, window, box, belt, infeed and box start), program display names, scan panel mode.
- `mock.js`: the simulated run, same payload as `/api/state`. `?example=running|terminated|waiting|all` holds the payloads recorded on the VM (`examples/`).
- `plant3d.html`, `plant3d.css`, `plant3d.js`: the 3D plant view, a second page beside this screen (contract and options: [CONTRACT.md](./CONTRACT.md), "3D plant view"). Every moving part follows the line state. Open `/plant3d.html` on the controller, or on localhost for the scripted run. `plant3d-feed.js` picks the state to show, `plant3d-scene.js` moves the parts, `plant3d-machine.js` holds the models (built in code, sized from `/api/config`) and `plant3d-light.js` draws light and shadow.
- `recordings/`: the controller's event stream recorded on the QEMU VM, played with `plant3d.html?replay=stop-and-start`, and the script that records it.
- `vendor/three/`: three.js 0.187.0 for the 3D view (MIT; version and hashes in `vendor/three/SOURCE.md`).
- `examples/`: `/api/state` and `/api/config` recorded on the QEMU VM (line running, runtime terminated, waiting for Start).
- `fonts/`: Barlow Semi Condensed (headings and state words) and B612 (text and numbers), both under the SIL Open Font License (licence files alongside).

## French

`i18n.js` holds the French words, keyed by the English string, plus patterns for lines with numbers. The other scripts keep their English strings and call `tr()` only where a text reaches the screen, after every comparison, so the event log lines from the controller are translated for display only. A line with no entry stays in English. The status bar has the language switch, which keeps the other options. After adding or rewording a text, add its French to `i18n.js`.

The floor view's cards read `recordings/floor-cards.fr.json` in French. On the site, the French floor view is `/fr/floor/`, written by `scripts/site-floor.sh` from `shopfloor.html` and `i18n.js`.

## Start and the controller

After a restart the supervisor holds the outputs until an operator presses Start. The event log shows the supervisor's "Runtime restarted (restart N)." as "Runtime starting again. Belt stays stopped." and its "Runtime restarted. Outputs held safe until Start." as "Runtime back. Belt stays stopped until an operator presses Start.". The log never says "restarted" on its own, which a viewer reads as the machine starting by itself, and every line about the runtime coming back says the belt stays stopped. The supervisor's "Outputs held safe until Start." shows as "Outputs stay safe until an operator presses Start.", and the plant's "Program changed. Scan paused N ms, outputs held, belt kept moving." as "... outputs kept their last values, belt kept moving.". Until Start, the supervisor panel's state reads "Waiting for Start", not "Restarted" (set smaller in the compact layout so it stays on one line). The page enables Start when `plc.state` is `RUNNING`, `belt.running` is false, `supervisor.state` is `SAFE_STATE` and `supervisor.last_event` says the outputs are held until Start. The button sends `POST /api/start`. If that fails, the page says so under the alarm banner and keeps the button enabled.

What the numbers mean:

- Offset: where the gate opened, measured from the gate (300 mm past the arrival beam). +2 mm means 2 mm past the gate.
- Divert window: 300 to 320 mm, the gate plus `divert_window_mm`. A box is on target when the gate opened inside it. The window is a limit, not a measurement.
- Late scans: `plc.overruns`, scans that started more than 1.5 times the scan period after the one before, counted since the runtime started.

During a program switch the plant holds the outputs, so the belt keeps moving while the scan pauses for about 0.6 s. On a runtime kill the plant makes the outputs safe as soon as the runtime's I/O link closes, then the supervisor restarts the runtime and holds the outputs until Start.

Program switches are made from the host (`qnx/load-program.sh`), so the page shows them but has no control for them. The belt slowdown is set with `POST /api/command` (`slowdown=1` or `slowdown=0`) by `qnx/demo-sim.sh`. The page does not offer a control for it.

Each box's gate opening and program come from `boxes[].fired_at_mm` and `boxes[].program`.
