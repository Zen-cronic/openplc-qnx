// The 3D shop floor on the first screen, for ?hero=center and ?hero=bg. A still picture paints first. The 3D floor
// (floor/, a copy of the floor view in hmi/) loads in a frame only once the page has loaded and gone quiet, and only on
// a large screen with a mouse, when motion is allowed. Elsewhere a button loads it. It replays recordings and draws
// nothing while it is out of view, while the tab is hidden or while the page's motion is paused.
const root = document.documentElement, hero = root.dataset.hero;
const stage = document.getElementById('floor-stage');
const play = document.getElementById('floor-play'), note = document.getElementById('floor-note');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const big = matchMedia('(min-width: 721px) and (pointer: fine)');
// t=28: Conveyor 1's recording reaches the termination about 6 s after the floor appears. As a background it plays at
// half speed. On a wide screen it holds a fixed view with the four stations named under it (&frame=hero).
const SRC = `floor/?embed=1&tour=0&t=28&bake=24,2048${hero === 'bg' ? `&rate=0.5${matchMedia('(min-width: 721px)').matches ? '&frame=hero' : ''}` : ''}`;
// The background keeps the four station plates alongside Conveyor 1. The centred version keeps its single plate.
const BARE = `
  #plant3d > :not(#view):not(.no3d):not(#mtags) { display: none !important; }
  #mtags .mtag:not([data-part="line"])${hero === 'bg' ? ':not([data-station])' : ''} { display: none !important; }
  #plant3d:not([data-frame="hero"]) #mtags .mtag[data-part="line"] h2 { background: var(--ink); color: var(--on-info); }
`;
let frame = null, drawn = false, inView = false;

function webgl() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
const still = () => root.classList.contains('still') || reduced.matches;
function tell() {
  if (!frame || !drawn) return;
  frame.contentWindow.postMessage({ floor: inView && !document.hidden && (!still() || frame.dataset.asked) ? 'play' : 'pause' }, location.origin);
}
// Conveyor 1's coils and state beside the floor follow the frame's Conveyor 1
const coil = { motor: document.querySelector('[data-f="motor"]'), gate: document.querySelector('[data-f="gate"]') }, word = document.querySelector('[data-f-word]');
function follow() {
  const d = frame.contentDocument, f = d?.getElementById('plant3d'), w = d?.getElementById('status-word');
  if (!f || !w) return;
  const show = () => {
    coil.motor.toggleAttribute('data-on', f.dataset.motor === 'on'); coil.gate.toggleAttribute('data-on', f.dataset.gate === 'open');
    // The page's own words for the same states
    const level = f.dataset.level || 'none', text = w.textContent.trim();
    word.textContent = level === 'alarm' ? 'Outputs off' : level === 'info' ? 'Waiting for Start' : level === 'warn' ? text : 'Running';
    word.dataset.level = level;
  };
  new MutationObserver(show).observe(f, { attributes: true, attributeFilter: ['data-motor', 'data-gate', 'data-level'] });
  new MutationObserver(show).observe(w, { childList: true, characterData: true, subtree: true });
  // The label on the floor names the machine only. Its state is beside the floor, in the page's own words.
  const name = () => { const h = d.querySelector('#mtags .mtag[data-part="line"] h2'); if (h && h.textContent !== 'Conveyor 1') h.textContent = 'Conveyor 1'; };
  if (hero !== 'bg') {
    new MutationObserver(name).observe(d.getElementById('mtags'), { childList: true, characterData: true, subtree: true });
    name();
  }
  show();
}
function load(asked) {
  if (frame) return;
  if (!webgl()) { note.hidden = false; play.hidden = true; return; }
  play.hidden = true;
  frame = document.createElement('iframe');
  Object.assign(frame, { src: SRC, title: '3D shop floor. Each machine replays PLC outputs recorded on QNX 8.0.', className: 'floor-frame', tabIndex: -1 });
  if (asked) frame.dataset.asked = '1';
  frame.addEventListener('load', () => { const st = frame.contentDocument.createElement('style'); st.textContent = BARE; frame.contentDocument.head.append(st); });
  stage.append(frame);
}
addEventListener('message', e => {
  if (e.origin !== location.origin || !frame || e.source !== frame.contentWindow || e.data?.floor !== 'drawn') return;
  drawn = true; stage.dataset.live = ''; follow(); tell();
});

if (hero !== 'ladder') {
  const records = () => import('./stations.js').then(m => m.showStations()).catch(e => console.warn(e.message));
  if (document.readyState === 'complete') records(); else addEventListener('load', records, { once: true });
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; tell(); }, { rootMargin: '100px' }).observe(stage);
  // "Pause all motion" in the footer sets .still on the page
  let paused = root.classList.contains('still');
  new MutationObserver(() => {
    if (paused === root.classList.contains('still')) return;
    paused = !paused; if (frame) delete frame.dataset.asked; tell();
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
  reduced.addEventListener('change', tell);
  document.addEventListener('visibilitychange', tell);
  play.addEventListener('click', () => load(true));
  const saveData = navigator.connection?.saveData, lowMemory = (navigator.deviceMemory ?? 8) < 4;
  if (big.matches && !reduced.matches && !saveData && !lowMemory) {
    const idle = window.requestIdleCallback ?? (f => setTimeout(f, 200));
    const go = () => idle(() => setTimeout(() => { if (!still()) load(false); else play.hidden = false; }, 600), { timeout: 4000 });
    if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
  } else play.hidden = false;
}
