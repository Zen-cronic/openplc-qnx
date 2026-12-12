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

Everything that moves reads that one line, so terminating it stops the whole page. With reduced motion, or "Pause all motion" in the footer, the page stands still and a slider moves the box. Without WebGL, a flat drawing replaces the 3D one.

## The shop floor

The first screen shows the floor view from `hmi/shopfloor.html`, copied into `floor/` by `scripts/site-floor.sh` so this folder still deploys on its own. The copy uses this folder's three.js and fonts. Conveyor 1 replays `floor/recordings/floor-tour.json`, a recorded run of the controller on the QNX virtual machine, and each of the other ten machines replays one third-party program's outputs recorded on QNX (`floor/recordings/third-party/`). The page says it is a replay and not connected to a QNX machine.

To keep the page fast, a still picture paints first, in a box whose shape is fixed per screen size, so nothing moves when the 3D arrives. The 3D floor loads in a frame only after the page has loaded and gone quiet, and only on a large screen with a mouse when motion is allowed. Phones, reduced motion and Save-Data get a "Play the 3D floor" button instead. The frame draws nothing while it is out of view or while "Pause all motion" is on. Without WebGL the still stays, with a line saying so. The line below loads its own 3D only when it comes near the screen.

If the floor's look changes, render new stills from the copy at the same moment the page starts it (`t=28` in `js/floor.js`), with the camera buttons hidden: 1200x400, 1880x626 and 2880x960 for the wide one, 390x468 at a pixel ratio of 2 for the tall one.
