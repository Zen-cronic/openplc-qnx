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
| The shop floor on the first screen | the floor view in `hmi/`, then run `scripts/site-floor.sh` to copy it into `floor/`. Its night stills are `img/floor-b2-wide-*.webp` and `img/floor-b2-tall-780.webp`. Shoot them again from the served page after the floor changes |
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

The 3D floor is `floor/`, a copy of `hmi/shopfloor.html` made by `scripts/site-floor.sh`. `js/floor3d.js` loads it the same way the earlier page did: a still picture paints first, the frame loads only after the page has loaded and gone quiet on a large screen with a mouse when motion is allowed, and phones, reduced motion and Save-Data get a "Play the 3D floor" button. The frame draws nothing while it is out of view, while the tab is hidden or while "Pause all motion" is on. The page hides the frame's own labels and buttons, because it shows its own words.

Below the floor, the other ten machines are listed as rungs. Each names its program's author and licence, and each output is a coil that fills blue when it is on. They replay the third-party recordings made scan by scan on the QNX virtual machine (`floor/recordings/third-party/`), moving on to the next moment only every 3 s, and hold still while the page stands still (`js/floor.js`). The page says it is a replay and not connected to a QNX machine.
