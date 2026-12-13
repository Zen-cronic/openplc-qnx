# Landing page

A static page with no build step. The folder works on its own, so it can be deployed without the rest of the repo.

Preview it from the repo root, then open http://127.0.0.1:5393/:

```
python3 -m http.server 5393 --bind 127.0.0.1 --directory site
```

## What to change

| To change | Edit |
|---|---|
| The project title | `<title>` in `index.html`, its only use on the page |
| The main heading | `#headline` in `index.html` |
| The state names, such as "Controller stopped" | `STATES` in `config.js` |
| The shop floor on the first screen | the floor view in `hmi/`, then run `scripts/site-floor.sh` to copy it into `floor/`. Its stills are `img/floor-wide-*.webp` (3:1) and `img/floor-tall-780.webp` (5:6) |
| The demo video | `DEMO_VIDEO_YOUTUBE_ID` in `config.js`. While it's empty, the page has no video section |
| The social preview image | `og:image` in `index.html`. Put the public address in front once there is one |

Before publishing, check that the repo is public and that the pull requests and issues are still open, because the page says they are.

## What drives it

`js/line.js` replays the sorting line. It reads the geometry, belt speed and restart times from `data/recorded/`, which was recorded on the QNX 8.0 virtual machine, and runs the same rungs as `editor-projects/` every 10 ms. It isn't connected to a QNX machine, and the page says so. `data/terminations.js` holds the 205 measured times behind F3 in `FACTS.md`.

Everything that moves reads that one line, so terminating it stops the whole page. With reduced motion, or "Pause all motion" in the footer, the page stands still and a slider moves the box.

The page is drawn as a ladder diagram. Two power rails run down the sides and each section is a numbered rung. Blue means energised, red means Terminate and outputs off, and yellow means waiting for Start. When the runtime is terminated the rails lose power from the top down, and they get it back when the runtime restarts. `js/drawing.js` draws the line from above as a machine drawing, `js/ladder.js` draws the program's rungs, and `js/charts.js` draws the two measured charts. Fonts are League Gothic for headings and Epilogue for text, both under the Open Font License (`fonts/OFL-*.txt`).

## The shop floor

The first screen lists eleven machines as rungs, and each output is a coil that fills blue when it is on. Conveyor 1 is this project's line from `js/line.js`. Each of the other ten replays one third-party program's outputs, recorded scan by scan on the QNX virtual machine (`floor/recordings/third-party/`), in a loop at the recorded scan time (`js/floor.js`). The rung names each program's author and licence. The page says it is a replay and not connected to a QNX machine.

The rungs are plain markup, so the first paint already has the whole floor and nothing moves when the recordings arrive. The replay updates about 20 times a second, only while the floor is on screen, and holds one fixed moment while the page stands still. `floor/` still holds the 3D floor from `hmi/shopfloor.html` (copied by `scripts/site-floor.sh`), which this page no longer loads.
