// Runs the page: one replayed line (js/line.js), one animation loop, and every part of the page drawn from that line.
// The ten other machines on the first screen replay their own recordings (js/floor.js).
import { SITE } from '../config.js';
import { L, fixed } from './lang.js';
import { TERMINATIONS_MS } from '../data/terminations.js';
import { Line, loadRecording, RECORDED_FALLBACK } from './line.js';
import { createDrawing } from './drawing.js';
import { createFloor } from './floor.js';
import { createLadder } from './ladder.js';
import { createTimes, createScans } from './charts.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;

// Video: no id in config.js, no section
if (SITE.DEMO_VIDEO_YOUTUBE_ID) {
  const v = $('#video'), f = document.createElement('iframe');
  v.className = 'sec'; v.innerHTML = '<div class="head"><h2 id="video-h">' + L('Watch the demo', 'Voir la démo') + '</h2></div>';
  Object.assign(f, { src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(SITE.DEMO_VIDEO_YOUTUBE_ID)}`, title: L('Demo video', 'Vidéo de démonstration'), allowFullscreen: true, loading: 'lazy' });
  f.style.cssText = 'width:100%;aspect-ratio:16/9;border:2px solid var(--ink)'; v.append(f); v.hidden = false;
}

// Phone menu
const menu = $('#menu'), nav = $('#nav');
menu.addEventListener('click', () => { const open = !nav.classList.contains('open'); nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', String(open)); });
nav.addEventListener('click', e => { if (e.target.closest('a')) { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); } });
addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); menu.focus(); } });

const line = new Line(await loadRecording().catch(() => RECORDED_FALLBACK));
const prefers = matchMedia('(prefers-reduced-motion: reduce)');
let still = prefers.matches, wake = 0;
const poke = (ms = 1500) => { wake = performance.now() + ms; };

// Conveyor 1's small belt is on the first screen only in the ladder version. With the 3D floor, the floor shows it.
const ladderHero = root.dataset.hero === 'ladder';
const heroBelt = ladderHero ? createDrawing($('#c1-belt'), line, true) : null;
heroBelt?.draw(performance.now(), 0, true);
// Everything below the first screen is built afterwards, one piece per task, so no single task holds up the page.
// Each piece is drawn once when built, so a part that starts off screen is never seen half built.
let drawing = null, progDrawing = null, plantDrawing = null, ladder = null, times = null, scans = null;
const later = [
  () => { drawing = createDrawing($('#draw'), line); drawing.draw(performance.now(), 0, true); },
  () => { progDrawing = createDrawing($('#draw-program'), line, true); progDrawing.draw(performance.now(), 0, true); },
  () => { plantDrawing = createDrawing($('#draw-plant'), line, true); plantDrawing.draw(performance.now(), 0, true); },
  () => { ladder = createLadder($('#ladder'), line); ladder.draw(); },
  () => { times = createTimes($('#times')); },
  () => { scans = createScans($('#scans')); },
];
const idle = window.requestIdleCallback || (f => setTimeout(f, 1));
const buildNext = () => { const f = later.shift(); if (!f) return; f(); poke(); idle(buildNext, { timeout: 400 }); };
const startBuild = () => setTimeout(() => idle(buildNext, { timeout: 400 }), 0);
if (document.readyState === 'complete') startBuild(); else addEventListener('load', startBuild, { once: true });
// The station list also has .floor and .rungs. Load the program replays only
// when their own figure is near the viewport.
const machineFigure = $('figure.floor');
let floor = null;
new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  createFloor($('.rungs', machineFigure)).then(f => { floor = f; poke(); });
}, { rootMargin: '200px' }).observe(machineFigure);

// Which parts are on screen. Anything off screen isn't drawn.
const vis = {};
const watch = (key, el, margin = '80px') => new IntersectionObserver(es => { vis[key] = es[es.length - 1].isIntersecting; if (vis[key]) poke(); }, { rootMargin: margin }).observe(el);
watch('hero', machineFigure); watch('draw', $('#draw')); watch('bench', $('.bench')); watch('flow', $('#flow')); watch('times', $('#times'), '-12% 0px'); watch('scans', $('#scans'), '-10% 0px');

// State: the words, colours and buttons that follow the line
const word = p => SITE.STATES[p][0], say1 = p => SITE.STATES[p][1];
const FLOW = {
  running: { sup: ['', L('Watching the runtime', 'Surveille le runtime')], run: ['', L('Running the ladder program', 'Exécute le programme ladder')], dev: ['', L('Controls the motor and gate', 'Commande le moteur et le volet')] },
  safe: { sup: ['act', L('Restarting the runtime', 'Redémarre le runtime')], run: ['gone', L('Terminated', 'Arrêté de force')], dev: ['safe', L('Turned the outputs off', 'A coupé les sorties')] },
  waiting: { sup: ['', L('Watching the runtime', 'Surveille le runtime')], run: ['', L('Running the program again', 'Exécute de nouveau le programme')], dev: ['wait', L('Keeps the outputs off until Start', 'Garde les sorties coupées jusqu’à Marche')] },
};
const say = (k, t) => { const n = $(`[data-say="${k}"]`); if (n.textContent !== t) n.textContent = t; };
const sayLine = t => { for (const n of $$('[data-line]')) if (n.textContent !== t) n.textContent = t; };
const enable = (b, v) => b.setAttribute('aria-disabled', String(!v));
function showPhase() {
  const p = line.phase;
  root.dataset.phase = p;
  for (const n of $$('[data-word]')) n.textContent = word(p);
  sayLine(say1(p));
  for (const b of $$('[data-act="terminate"]')) { enable(b, p === 'running'); }
  for (const b of $$('[data-act="start"]')) enable(b, p === 'waiting');
  for (const b of $$('[data-act="line"]')) {
    b.textContent = p === 'waiting' ? L('Start', 'Marche') : L('Terminate the runtime', 'Forcer l’arrêt du runtime');
    b.dataset.does = p === 'waiting' ? 'start' : 'stop'; enable(b, p !== 'safe');
  }
  for (const [k, [look, text]] of Object.entries(FLOW[p])) { $(`[data-node="${k}"]`).dataset.look = look; say(k, text); }
  poke();
}
const step = n => { for (const li of $$('#steps li')) li.toggleAttribute('data-done', +li.dataset.step <= n); };

// Terminate: the outputs go off at once. The time shown is one of the 205 measured ones, picked at random.
const mark = $('.ruler-mark');
let last = -1;
function terminate() {
  if (!line.terminate()) return;
  let i; do i = Math.floor(Math.random() * TERMINATIONS_MS.length); while (i === last);
  last = i;
  const ms = TERMINATIONS_MS[i];
  times?.mark(i);
  $('#ruler-text').innerHTML = `<b>${fixed(ms, 3)} ms</b><span>${L('Outputs off. One of the 205 measured times, picked at random.', 'Sorties coupées. Un des 205 temps mesurés, choisi au hasard.')}</span>`;
  mark.style.left = `${ms * 10}%`;
  for (const a of mark.getAnimations()) a.cancel();
  mark.style.opacity = 1;
  if (!still) mark.animate([{ transform: 'translateY(-100%)' }, { transform: 'none' }], { duration: 110, easing: 'ease-in' });
  sayLine(L(`${say1('safe')} ${ms.toFixed(3)} ms after terminate, in one of the 205 measured runs.`, `${say1('safe')} ${fixed(ms, 3)}\u00a0ms après l’arrêt forcé, dans un des 205 essais mesurés.`));
  step(1); setTimeout(() => line.phase === 'safe' && step(2), still ? 0 : 320);
}
const start = () => { if (line.start()) step(4); };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || b.getAttribute('aria-disabled') === 'true') return;
  const act = b.dataset.act;
  if (act === 'start' || (act === 'line' && line.phase === 'waiting')) start(); else terminate();
});
// In the still version nothing moves after Start, so the box is put back where the slider says and the restarted
// program sees it arrive. Otherwise the ladder would show an empty queue with the box sitting at the gate.
line.addEventListener('phase', () => { const p = line.phase, kept = p === 'safe' ? $('[data-line]').textContent : null; showPhase(); if (kept) sayLine(kept); if (p === 'waiting') step(3); if (still && p === 'running') pose(); });

// The last box, in words
const verdict = $('#verdict');
const setVerdict = (look, text) => { verdict.dataset.look = look; if (verdict.textContent !== text) verdict.textContent = text; };
line.addEventListener('box', ({ detail: b }) => {
  if (b.result === 'diverted') setVerdict('diverted', L(`Box ${b.id} diverted. The gate opened within ${Math.max(1, b.offset)} mm.`, `Boîte ${b.id} déviée. Le volet s’est ouvert à ${Math.max(1, b.offset)}\u00a0mm près.`));
  else if (b.result === 'missed') setVerdict('missed', L(`Box ${b.id} missed. The gate opened ${-b.offset} mm early.`, `Boîte ${b.id} manquée. Le volet s’est ouvert ${-b.offset}\u00a0mm trop tôt.`));
  else {
    setVerdict('note', L(`Box ${b.id} passed. The restarted program never saw it arrive.`, `La boîte ${b.id} est passée. Le programme redémarré ne l’a pas vue arriver.`));
    if (line.phase === 'running') sayLine(L(`Box ${b.id} goes past the gate. The restarted program never saw it arrive.`, `La boîte ${b.id} dépasse le volet. Le programme redémarré ne l’a pas vue arriver.`));
    return;
  }
  if (line.phase === 'running') sayLine(say1('running'));
});
line.addEventListener('program', () => {
  if (!still && line.nextProgram) setVerdict('note', L('The program changes after this box.', 'Le programme change après cette boîte.'));
  else if (!still && line.pauseUntil > line.t) setVerdict('note', L('Changing the program. The belt keeps moving.', 'Changement de programme. Le convoyeur continue d’avancer.'));
  else if (verdict.dataset.look === 'note') setVerdict('', '');
  poke();
});
for (const r of $$('input[name="program"]')) r.addEventListener('change', () => { line.setProgram(r.value); if (still) pose(); });
$('#slow').addEventListener('change', e => { line.setSlow(e.target.checked); if (still) pose(); });

// Still version: for reduced motion, or when the visitor pauses the page. A slider moves the box instead.
const scrub = $('#scrub-in');
function pose() { if (line.phase !== 'running') return; setVerdict('', ''); line.poseAt(+scrub.value); poke(); }
scrub.addEventListener('input', pose);
function setStill(v) {
  still = v; root.classList.toggle('still', v);
  $('#scrub').hidden = !v;
  const b = $('#motion'); b.textContent = v ? L('Play all motion', 'Relancer les animations') : L('Pause all motion', 'Mettre les animations en pause'); b.setAttribute('aria-pressed', String(v));
  if (!v) line.resume(); poke();
}
$('#motion').addEventListener('click', () => setStill(!still));
prefers.addEventListener('change', () => setStill(prefers.matches));

// Timing chart range
for (const b of $$('[data-range]')) b.addEventListener('click', () => {
  for (const o of $$('[data-range]')) o.setAttribute('aria-pressed', String(o === b));
  times?.setRange(b.dataset.range, performance.now(), still); poke();
});

// Section links: mark the one in view
const links = $$('.top nav a');
const spy = new IntersectionObserver(es => { for (const e of es) { const a = links.find(l => l.hash === `#${e.target.id}`); if (!a) continue; if (e.isIntersecting) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); } }, { rootMargin: '-45% 0px -50%' });
for (const a of links) spy.observe($(a.hash));

// The messages between the runtime and /dev/plc: one second on screen for each 10 ms scan
const wIn = $('.w-in'), wOut = $('.w-out');
let msg = 0;
function drawFlow(dt) {
  // The messages no longer travel along the wires: the page keeps motion to the line itself
  const live = false;
  const a = msg < 0.5, k = a ? msg * 2 : msg * 2 - 1;
  wIn.toggleAttribute('data-go', live && a); wOut.toggleAttribute('data-go', live && !a);
  wIn.style.setProperty('--p', (1 - k).toFixed(3)); wOut.style.setProperty('--p', k.toFixed(3));
  say('motor', line.motor ? L('On', 'En marche') : L('Off', 'Arrêté')); say('gate', line.gate ? L('Open', 'Ouvert') : L('Closed', 'Fermé'));
}
// Conveyor 1's coils on the first screen
const c1 = { motor: $('[data-c1="motor"]'), gate: $('[data-c1="gate"]') };
function drawC1() { c1.motor.toggleAttribute('data-on', line.motor); c1.gate.toggleAttribute('data-on', line.gate); }

// The loop
let prev = performance.now(), floorAt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = now - prev, dt = Math.min(raw, 50); prev = now;
  if (!still || line.phase === 'safe') line.step(dt);
  const active = line.moving && !still || now < wake || line.phase === 'safe';
  if (vis.hero) {
    if (active && ladderHero) { heroBelt.draw(now, dt, still); drawC1(); }
    if (floor && (still || now - floorAt > 50)) { floorAt = now; floor.draw(now, still); }
  }
  if (vis.draw && active) drawing?.draw(now, dt, still);
  if (vis.bench && active) { progDrawing?.draw(now, dt, still); ladder?.draw(); }
  if (vis.times) times?.draw(now, still);
  if (vis.scans) scans?.draw(now, still);
  if (vis.flow && (active || line.scanning)) drawFlow(dt);
  if (vis.flow && active) plantDrawing?.draw(now, dt, still);
}
addEventListener('resize', () => { times?.layout(); scans?.layout(); if (line.program === 'gate_position') ladder?.relax(); poke(); });
showPhase(); setStill(still); if (still) pose();
requestAnimationFrame(frame);
document.fonts.ready.then(() => { times?.layout(); scans?.layout(); poke(); });
export { line };
