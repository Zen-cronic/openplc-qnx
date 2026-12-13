// The shop floor on the first screen. A still picture paints first. The 3D floor (floor/, a copy of the floor view in
// hmi/) loads in a frame only once the page has loaded and gone quiet, and only on a large screen with a mouse, when
// motion is allowed. Elsewhere a button loads it. It replays recordings and draws nothing while it is out of view,
// while the tab is hidden or while the page's motion is paused.
const root = document.documentElement, stage = document.getElementById('floor-stage');
const play = document.getElementById('floor-play'), note = document.getElementById('floor-note');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const big = matchMedia('(min-width: 721px) and (pointer: fine)');
// t=28: Conveyor 1's recording reaches the termination about 6 s after the floor appears
const SRC = 'floor/?embed=1&tour=0&t=28&bake=24,2048';
let frame = null, drawn = false, inView = false;

function webgl() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
const still = () => root.classList.contains('still') || reduced.matches;
function tell() {
  if (!frame || !drawn) return;
  frame.contentWindow.postMessage({ floor: inView && !document.hidden && (!still() || frame.dataset.asked) ? 'play' : 'pause' }, location.origin);
}
function load(asked) {
  if (frame) return;
  if (!webgl()) { note.hidden = false; play.hidden = true; return; }
  play.hidden = true;
  frame = document.createElement('iframe');
  Object.assign(frame, { src: SRC, title: '3D shop floor. Each machine replays PLC outputs recorded on QNX 8.0.', className: 'floor-frame' });
  if (asked) frame.dataset.asked = '1';
  stage.append(frame);
}
addEventListener('message', e => {
  if (e.origin !== location.origin || !frame || e.source !== frame.contentWindow || e.data?.floor !== 'drawn') return;
  drawn = true; stage.dataset.live = ''; tell();
});
new IntersectionObserver(([e]) => { inView = e.isIntersecting; tell(); }, { rootMargin: '100px' }).observe(stage);
// "Pause all motion" in the footer sets .still on the page
let paused = root.classList.contains('still');
new MutationObserver(() => {
  if (paused === root.classList.contains('still')) return;
  paused = !paused; if (frame) delete frame.dataset.asked; tell();
}).observe(root, { attributes: true, attributeFilter: ['class'] });
reduced.addEventListener('change', tell);
// A hidden tab draws nothing
document.addEventListener('visibilitychange', tell);
play.addEventListener('click', () => load(true));

const saveData = navigator.connection?.saveData, lowMemory = (navigator.deviceMemory ?? 8) < 4;
if (big.matches && !reduced.matches && !saveData && !lowMemory) {
  const idle = window.requestIdleCallback ?? (f => setTimeout(f, 200));
  const go = () => idle(() => setTimeout(() => { if (!still()) load(false); else play.hidden = false; }, 600), { timeout: 4000 });
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
} else play.hidden = false;
