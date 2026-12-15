// The 3D plant floor on the first screen. A still picture paints first. The plant (plant/plant.js, built from
// plant-view/) loads only once the page has loaded and gone quiet, and only on a large screen with a mouse, when motion
// is allowed. Elsewhere a button loads it. Conveyor 1 replays its recorded run, ten machines replay programs by other
// people recorded on QNX, and the rest is scenery. It draws nothing while it is out of view or the tab is hidden, and
// holds still while the page's motion is paused.
import { L } from './lang.js';

const root = document.documentElement, hero = root.dataset.hero;
const stage = document.getElementById('floor-stage');
const play = document.getElementById('floor-play'), note = document.getElementById('floor-note');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const big = matchMedia('(min-width: 721px) and (pointer: fine)');
const film = new URLSearchParams(location.search).get('film') === '1';
// On a wide screen the headline covers the left of the floor, so the plant draws its resting view this far right
const SHIFT = hero === 'bg' ? 0.17 : 0;
// and the plant fits its resting view into the part of the floor right of the headline's longest line
function headlineReach() {
  const text = document.querySelector('.hero-text'), range = document.createRange();
  if (hero !== 'bg' || !text) return 0;
  let right = 0;
  for (const el of text.children) { range.selectNodeContents(el); right = Math.max(right, range.getBoundingClientRect().right); }
  return Math.max(0, right - stage.getBoundingClientRect().left);
}
let plant = null, host = null, asked = false;

function webgl() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
const still = () => root.classList.contains('still') || (reduced.matches && !asked);
function tell() { plant?.setStill(still()); }
// Conveyor 1's coils and state beside the floor follow the plant's Conveyor 1, in the page's own words
const coil = { motor: document.querySelector('[data-f="motor"]'), gate: document.querySelector('[data-f="gate"]') }, word = document.querySelector('[data-f-word]');
function follow({ motor, gate, level, word: text }) {
  coil.motor?.toggleAttribute('data-on', motor); coil.gate?.toggleAttribute('data-on', gate);
  if (!word) return;
  word.textContent = level === 'alarm' ? L('Outputs off', 'Sorties coupées') : level === 'info' ? L('Waiting for Start', 'En attente de Marche') : level === 'warn' ? text : L('Running', 'En marche');
  word.dataset.level = level;
}
async function load(byHand) {
  if (host) return;
  if (!webgl()) { note.hidden = false; play.hidden = true; return; }
  asked = byHand; play.hidden = true;
  host = document.createElement('div');
  host.className = 'floor-plant';
  stage.append(host);
  try {
    const { mount } = await import('../plant/plant.js');
    plant = await mount(host, {
      headline: hero === 'bg' ? false : undefined, status: false, note: false, shift: SHIFT, clear: headlineReach, frame: 'hero', film,
      still: still(), play: byHand, lineHref: '#line', onC1: follow,
      onReady: () => { stage.dataset.live = ''; },
    });
  } catch (e) {
    console.error(e); host.remove(); host = null; note.hidden = false;
  }
}

if (hero !== 'ladder') {
  // "Pause all motion" in the footer sets .still on the page
  new MutationObserver(tell).observe(root, { attributes: true, attributeFilter: ['class'] });
  reduced.addEventListener('change', tell);
  play.addEventListener('click', () => load(true));
  const saveData = navigator.connection?.saveData, lowMemory = (navigator.deviceMemory ?? 8) < 4;
  if ((big.matches || film) && !reduced.matches && !saveData && !lowMemory) {
    const idle = window.requestIdleCallback ?? (f => setTimeout(f, 200));
    const go = () => idle(() => setTimeout(() => { if (!still()) load(false); else play.hidden = false; }, 600), { timeout: 4000 });
    if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
  } else play.hidden = false;
}
