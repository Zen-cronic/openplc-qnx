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

| Option | Effect |
|---|---|
| `?mock=1` | Play the simulated run anywhere. Localhost plays it by default. |
| `?live=1` | Use the real endpoints even on localhost. |
| `?t=<s>` | Start the simulated run at that second. |
| `?pause=1` | Hold the simulated run at `t`. |
| `?rate=<n>` | Play faster or slower. |
| `?hold=1` | After the restart, wait for the Start button instead of pressing it after 3 s. |
| `?scan=number` or `?scan=ontime` | Scan panel shows the scan period and last scan time, or only "On time". The default is `scanDisplay` in `config.js`. |
| `?layout=full`, `compact` or `stacked` | Force a layout. By default the page picks one from the window size: `compact` below 1280 px wide in landscape (the 960x540 film half), `stacked` on narrow portrait screens. |
| `?theme=cabinet`, `dark` or `print` | Colour options under review. `cabinet` is the default. |

Simulated run, in seconds: box 1 misses at 3.25, program switch 5.0 to 5.8, box 2 diverted at 9.5, runtime killed at 12.0, restart at 15.0, waiting for Start 16.2 to 19.2, box 3 diverted at 20.75.

## Selectors for scripted capture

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

It also carries `data-plc`, `data-supervisor`, `data-program` (program id), `data-layout`, `data-scan` and `data-link` (`live`, `stale` or `connecting`).

Test ids: `screen`, `alarm`, `start`, `belt`, `gate`, `verdict` (with `data-result`), `plc-state`, `program`, `scan`, `supervisor`, `restarts`, `events`, `recent`.

Example: `await page.waitForSelector('#screen[data-state="safe-state"]')`.

## Files

- `index.html`, `styles.css`, `app.js`: the page.
- `config.js`: line geometry (replaced by `GET /api/config` in live mode), program display names, scan panel mode.
- `mock.js`: the simulated run, same payload as `/api/state`.
- `fonts/`: Barlow Semi Condensed (headings and state words) and B612 (text and numbers), both under the SIL Open Font License (licence files alongside).

## Open questions for the controller side

1. Start button: the page sends `POST /api/start` and enables the button when the supervisor is OK, `plc.state` is `RUNNING` and `belt.running` is false. The contract has no Start yet.
2. Program switch: is there an endpoint for it, or is the switch only made from the editor? The page shows the switch but has no control for it.
3. During a switch, does `belt.running` stay true while `plc.state` is `STOPPED`? The page says "The belt kept running" only when it stays true.
4. Belt slowdown in the demo: is it set from the plant, or should the page offer a control?
5. Where does the belt start relative to the arrival beam? `config.js` assumes 100 mm before it (`infeed_mm`). Adding it to `/api/config` would remove the guess.
6. Event text: the page shows `events[].text` as sent, replacing program ids with names. Wording like "Box 2 missed. Gate opened 75 mm early." reads best on camera.
7. Could `boxes[]` carry `fired_at_mm` and `program` per box? The page now assigns each gate opening to the nearest box that has none yet.
8. MIME types from `hmi-server` for `.html`, `.css`, `.js`, `.ttf` and `.svg`.
