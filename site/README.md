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
| The 3D plant on the first screen | `plant-view/` (React and three.js), built into `plant/plant.js` with `cd plant-view && npm ci && npx vite build`. The plant reads `floor/recordings/` (Conveyor 1's compact recording `conveyor1.json` comes from `node plant-view/scripts/compact-replay.mjs floor/recordings/floor-tour.json floor/recordings/conveyor1.json`). Its stills are `img/floor-plant-wide-*.webp` and `img/floor-plant-tall-780.webp`, shot from the plant-view preview (`npx vite`, then `?still=1&from=34&frame=hero&shift=0.17&headline=0&status=0&note=0` at 1440 by 768, and `?still=1&from=34&frame=hero&headline=0&status=0&note=0` at 390 by 468, both at 2x, with the view buttons and hint hidden). Shoot them again after the plant changes |
| Colours and fonts | `palette-b2.css`, which sets the night colours on `<html data-palette="b2">`. `styles.css` holds the layout and the light colours it replaces |
| The tab icon | `favicon.svg`, with `favicon-32.png` and `apple-touch-icon.png` drawn from it at 32 and 180 px |
| The 3D stills shown before each model loads | `img/3d/<name>-wide.webp` and `-tall.webp`, shot from the served page at 1440 and 390 px wide |
| The demo video | `DEMO_VIDEO_YOUTUBE_ID` in `config.js`. While it's empty, the page has no video section |
| The social preview image | `og:image` in `index.html`. Put the public address in front once there is one |

Before publishing, check that the repo is public and that the pull requests and issues are still open, because the page says they are.

## What drives it

`js/line.js` replays the sorting line. It reads the geometry, belt speed and restart times from `data/recorded/`, which was recorded on the QNX 8.0 virtual machine, and runs the same rungs as `editor-projects/` every 10 ms. It isn't connected to a QNX machine, and the page says so. `data/terminations.js` holds the 205 measured times behind F3 in `FACTS.md`.

Everything that moves reads that one line, so terminating it stops the whole page. With reduced motion, or "Pause all motion" in the footer, the page stands still and a slider moves the box.

The page is drawn as a ladder diagram. Two power rails run down the sides and each section is a numbered rung. Blue means energised, red means Terminate and outputs off, and yellow means waiting for Start. When the runtime is terminated the rails lose power from the top down, and they get it back when the runtime restarts. `js/drawing.js` draws the line from above as a machine drawing, `js/ladder.js` draws the program's rungs, and `js/charts.js` draws the two measured charts. Fonts are Saira Semi Condensed for headings and buttons, Literata for text, Martian Mono for figures, and Barlow and B612 for the words drawn on the 3D machines, all under the Open Font License. The program's rungs stay flat drawings.

## The shop floor

The first screen comes in three versions, picked with `?hero=` in the address. `?hero=bg` is the default.

- `?hero=center`: the 3D floor is the main picture, framed by the rails, with Conveyor 1's Motor and Gate coils and its state beside it. Those follow the frame's own Conveyor 1.
- `?hero=bg`: the 3D floor fills the first screen behind the headline, under a scrim in the page colour, and plays at half speed. On phones it sits below the headline instead.
- `?hero=ladder`: the eleven machines as rungs beside the headline, with Conveyor 1's small belt from `js/line.js`.

The 3D plant is `plant/plant.js`, built from `plant-view/`. `js/floor3d.js` mounts it into the first screen: a still picture paints first, and the plant loads only after the page has loaded and gone quiet, on a large screen with a mouse when motion is allowed. Phones, reduced motion and Save-Data get a "Play the 3D floor" button, and a browser without WebGL keeps the still with a line that says so. The plant draws nothing while it is out of view or the tab is hidden, and holds still while "Pause all motion" is on. The page's own headline stays, the plant shows no headline of its own, and Conveyor 1's coils beside the floor follow the plant's Conveyor 1. `?film=1` plays the tour once: Conveyor 1, its four stations, the ten recorded machines and the controller, then the whole floor. `floor/` holds the recordings the plant reads. The earlier floor view in it, a copy of `hmi/shopfloor.html` made by `scripts/site-floor.sh`, still opens on its own at `floor/` but the landing page no longer loads it.

Below the floor, the other ten machines are listed as rungs. Each names its program's author and licence, and each output is a coil that fills blue when it is on. They replay the third-party recordings made scan by scan on the QNX virtual machine (`floor/recordings/third-party/`), moving on to the next moment only every 3 s, and hold still while the page stands still (`js/floor.js`). The page says it is a replay and not connected to a QNX machine.
