// Renders docs/architecture/architecture.html at every size the project uses.
//   node docs/architecture/render.mjs [path to playwright's index.mjs]
// Writes docs/architecture.png (1600 x 1000, README), architecture-1800x1200.png (3:2 project page),
// architecture-1920x1080.png (film) and steps/step-N.png (1920 x 1080 film frames, frame N shows steps 1 to N).
// Prints the label check for each picture and fails if any two labels come within 8 px.
// Serves the repo on 127.0.0.1:5411 while it renders, because the 3D option loads ES modules from hmi/.
// Needs Playwright and a Chrome or Chromium. Set CHROME to the browser's path if Playwright has none of its own.
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, normalize } from 'node:path';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const STEPS = 4;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.json': 'application/json', '.css': 'text/css' };
const server = createServer((req, res) => {
  const file = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file));
});
await new Promise(ok => server.listen(5411, '127.0.0.1', ok));

const { chromium } = await import(process.argv[2] || 'playwright');
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const src = 'http://127.0.0.1:5411/docs/architecture/architecture.html';
const out = here;
let failed = false;
async function shot(width, height, file, step) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error') console.error(m.text()); });
  page.on('pageerror', e => console.error(e.message));
  await page.goto(src + (step === undefined ? '' : `?step=${step}`));
  await page.waitForSelector('html[data-ready="1"]', { timeout: 120000 });
  const check = await page.evaluate(() => document.documentElement.dataset.check);
  if (check) { const c = JSON.parse(check); console.log(`check ${width}x${height}${step === undefined ? '' : ` step ${step}`}: ${c.labels} labels, smallest text ${c.smallestTextPx.toFixed(1)} px, overlaps: ${c.overlaps.length ? c.overlaps.join('; ') : 'none'}`); if (c.overlaps.length) failed = true; }
  await page.screenshot({ path: file });
  await page.close();
  console.log(file);
}
mkdirSync(join(out, 'steps'), { recursive: true });
await shot(1600, 1000, join(out, '..', 'architecture.png'));
await shot(1800, 1200, join(out, 'architecture-1800x1200.png'));
await shot(1920, 1080, join(out, 'architecture-1920x1080.png'));
for (let n = 0; n <= STEPS; n++) await shot(1920, 1080, join(out, 'steps', `step-${n}.png`), n);
await browser.close();
server.close();
if (failed) { console.error('labels overlap: fix the layout'); process.exit(1); }
