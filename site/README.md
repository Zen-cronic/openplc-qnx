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
| The demo video | `DEMO_VIDEO_YOUTUBE_ID` in `config.js`. While it's empty, the page has no video section |
| The social preview image | `og:image` in `index.html`. Put the public address in front once there is one |

Before publishing, check that the repo is public and that the pull requests and issues are still open, because the page says they are.

## What drives it

`js/line.js` replays the sorting line. It reads the geometry, belt speed and restart times from `data/recorded/`, which was recorded on the QNX 8.0 virtual machine, and runs the same rungs as `editor-projects/` every 10 ms. It isn't connected to a QNX machine, and the page says so. `data/terminations.js` holds the 205 measured times behind F3 in `FACTS.md`.

Everything that moves reads that one line, so terminating it stops the whole page. With reduced motion, or "Pause all motion" in the footer, the page stands still and a slider moves the box. Without WebGL, a flat drawing replaces the 3D one.
