// Renders docs/architecture/architecture.html at every size the project uses.
//   node docs/architecture/render.mjs [path to playwright's index.mjs]
// Needs Playwright and a Chrome or Chromium. Set CHROME to the browser's path if Playwright has none of its own.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';
const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = await import(process.argv[2] || 'playwright');
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const src = pathToFileURL(join(here, 'architecture.html')).href;
async function shot(width, height, file, step) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto(src + (step === undefined ? '' : `?step=${step}`));
  await page.waitForSelector('html[data-ready="1"]');
  await page.screenshot({ path: file });
  await page.close();
}
mkdirSync(join(here, 'steps'), { recursive: true });
await shot(1600, 1000, join(here, '..', 'architecture.png'));
await shot(1800, 1200, join(here, 'architecture-1800x1200.png'));
await shot(1920, 1080, join(here, 'architecture-1920x1080.png'));
for (let n = 0; n <= 6; n++) await shot(1920, 1080, join(here, 'steps', `step-${n}.png`), n);
await browser.close();
