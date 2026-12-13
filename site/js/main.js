// Runs the page: one line (js/line.js), one animation loop, and every section drawn from that line.
import { SITE } from '../config.js';
import { TERMINATIONS_MS } from '../data/terminations.js';
import { Line, loadRecording, RECORDED_FALLBACK } from './line.js';
import { createPlan } from './plan.js';
import { createLadder } from './ladder.js';
import { createTimes, createScans } from './charts.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;

// Phone and tablet: the section links open from the Menu button. Escape, a click elsewhere or leaving the band closes it.
const menu = $('.menu'), band = $('.band');
const openMenu = v => { menu.setAttribute('aria-expanded', String(v)); band.classList.toggle('open', v); };
menu.addEventListener('click', () => openMenu(menu.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', e => { if (!menu.contains(e.target)) openMenu(false); });
document.addEventListener('focusin', e => { if (!band.contains(e.target)) openMenu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && band.classList.contains('open')) { openMenu(false); menu.focus(); } });

// Video: no id in config.js, no section
if (SITE.DEMO_VIDEO_YOUTUBE_ID) {
  const v = $('#video'), f = document.createElement('iframe');
  v.innerHTML = '<div class="wrap"><h2 id="video-h">Watch the demo</h2></div>';
  Object.assign(f, { src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(SITE.DEMO_VIDEO_YOUTUBE_ID)}`, title: 'Demo video', allowFullscreen: true, loading: 'lazy' });
  v.firstChild.append(f); v.hidden = false;
}

const line = new Line(await loadRecording().catch(() => RECORDED_FALLBACK));
const prefers = matchMedia('(prefers-reduced-motion: reduce)');
let still = prefers.matches, wake = 0, scene = null, sceneFailed = false, started = false;
const poke = (ms = 1500) => { wake = performance.now() + ms; };

const plan = createPlan($('#plan'), line), ladder = createLadder($('#ladder'), line);
const times = createTimes($('#times')), scans = createScans($('#scans'));
const small = [['flow', createPlan($('#plan-flow'), line, true)], ['try', createPlan($('#plan-try'), line, true)]];
let heroPlan = null;

// Which sections are on screen. Anything off screen isn't drawn.
const vis = {};
const watch = (key, el, margin = '80px') => new IntersectionObserver(es => { vis[key] = es[es.length - 1].isIntersecting; if (vis[key]) poke(); }, { rootMargin: margin }).observe(el);
watch('hero', $('#stage')); watch('times', $('#times'), '-12% 0px'); watch('bench', $('.bench')); watch('flow', $('#flow')); watch('try', $('#plan-try')); watch('scans', $('#scans'), '-10% 0px');
const strips = $$('[data-strip]').map((el, i) => {
  const belt = document.createElement('div'); belt.className = 'strip-belt'; el.append(belt);
  const boxes = [0, 1, 2, 3].map(k => { const b = document.createElement('i'); b.className = 'strip-box'; el.append(b); return b; });
  watch(`strip${i}`, el); return { belt, boxes, el };
});

// State: the words, colours and buttons that follow the line
const word = p => SITE.STATES[p][0], say1 = p => SITE.STATES[p][1];
const FLOW = {
  running: { sup: ['', 'Watching the runtime'], run: ['', 'Running the ladder program'], dev: ['', 'Controls the motor and gate'] },
  safe: { sup: ['act', 'Restarting the runtime'], run: ['gone', 'Terminated'], dev: ['safe', 'Turned the outputs off'] },
  waiting: { sup: ['', 'Watching the runtime'], run: ['', 'Running the program again'], dev: ['wait', 'Keeps the outputs off until Start'] },
};
const say = (k, t) => { const n = $(`[data-say="${k}"]`); if (n.textContent !== t) n.textContent = t; };
const enable = (b, v) => b.setAttribute('aria-disabled', String(!v));
function showPhase() {
  const p = line.phase;
  root.dataset.phase = p;
  const shown = p === 'running' && !started ? 'starting' : p;   // while the machine is still being put together
  root.classList.toggle('starting', shown === 'starting');
  for (const n of $$('[data-word]')) n.textContent = word(shown);
  $('#plate-line').textContent = say1(shown);
  $('[data-act="terminate"]').textContent = p === 'safe' ? 'Restarting' : 'Terminate the runtime';
  enable($('[data-act="terminate"]'), p === 'running'); enable($('[data-act="start"]'), p === 'waiting');
  for (const b of $$('[data-act="line"]')) {
    const small = b.classList.contains('btn-small');
    b.textContent = p === 'running' ? (small ? 'Terminate' : 'Terminate the runtime') : p === 'safe' ? 'Restarting' : 'Start';
    b.dataset.does = p === 'waiting' ? 'start' : 'stop'; enable(b, p !== 'safe');
  }
  for (const [k, [look, text]] of Object.entries(FLOW[p])) { $(`[data-node="${k}"]`).dataset.look = look; say(k, text); }
  scene?.invalidate(); poke();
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
  times.mark(i);
  $('#ruler-text').innerHTML = `<b>${ms.toFixed(3)} ms</b><span>Outputs off. Picked at random from 205 measured times.</span>`;
  mark.style.left = `${ms * 10}%`;
  for (const a of mark.getAnimations()) a.cancel();
  mark.style.opacity = 1;
  if (!still) mark.animate([{ transform: 'translateY(-100%)' }, { transform: 'none' }], { duration: 110, easing: 'ease-in' });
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
line.addEventListener('phase', () => { showPhase(); if (line.phase === 'waiting') step(3); if (still && line.phase === 'running') pose(); });

// The last box, in words
const verdict = $('#verdict');
const setVerdict = (look, text) => { verdict.dataset.look = look; if (verdict.textContent !== text) verdict.textContent = text; };
line.addEventListener('box', ({ detail: b }) => {
  if (b.result === 'diverted') setVerdict('diverted', `Box ${b.id} diverted. The gate opened within ${Math.max(1, b.offset)} mm.`);
  else if (b.result === 'missed') setVerdict('missed', `Box ${b.id} missed. The gate opened ${-b.offset} mm early.`);
  else {
    setVerdict('note', `Box ${b.id} passed. The restarted program never saw it arrive.`);
    if (line.phase === 'running') $('#plate-line').textContent = `Box ${b.id} goes past the gate. The restarted program never saw it arrive.`;
    return;
  }
  if (line.phase === 'running') $('#plate-line').textContent = say1('running');
});
line.addEventListener('program', () => {
  if (!still && line.nextProgram) setVerdict('note', 'The program changes after this box.');
  else if (!still && line.pauseUntil > line.t) setVerdict('note', 'Changing the program. The belt keeps moving.');
  else if (verdict.dataset.look === 'note') setVerdict('', '');
  poke();
});
for (const r of $$('input[name="program"]')) r.addEventListener('change', () => { line.setProgram(r.value); if (still) pose(); });
$('#slow').addEventListener('change', e => { line.setSlow(e.target.checked); if (still) pose(); });

// Still version: for reduced motion, or when the visitor pauses the page. A slider moves the box instead.
const scrub = $('#scrub-in');
function pose() { if (line.phase !== 'running') return; setVerdict('', ''); line.poseAt(+scrub.value); scene?.invalidate(); poke(); }
scrub.addEventListener('input', pose);
function setStill(v) {
  still = v; root.classList.toggle('still', v);
  $('#scrub').hidden = !v;
  const b = $('#motion'); b.textContent = v ? 'Play all motion' : 'Pause all motion'; b.setAttribute('aria-pressed', String(v));
  scene?.setStill(v); if (!v) line.resume(); poke();
}
$('#motion').addEventListener('click', () => setStill(!still));
prefers.addEventListener('change', () => setStill(prefers.matches));

// Timing chart range
for (const b of $$('[data-range]')) b.addEventListener('click', () => {
  for (const o of $$('[data-range]')) o.setAttribute('aria-pressed', String(o === b));
  times.setRange(b.dataset.range, performance.now(), still); poke();
});

// Band: the state word is the line's. While the shop floor fills the screen, the line isn't in view yet, so the word
// waits, rather than say "Running" over a floor whose Conveyor 1 may be waiting for Start.
// The watched area reaches far above the screen, so a jump past the line from the Menu still counts.
new IntersectionObserver(([e]) => { root.classList.toggle('at-line', e.isIntersecting); }, { rootMargin: '100000px 0px -30% 0px' }).observe($('#line'));
// Its button appears once the line's controls have scrolled up out of view, not while the line is still below: from
// the floor at the top it would stop a line nobody can see
new IntersectionObserver(([e]) => { $('.band [data-act="line"]').hidden = e.isIntersecting; }, { rootMargin: '0px 0px 100000px 0px' }).observe($('#console .keys'));
const links = $$('.band nav a');
const spy = new IntersectionObserver(es => { for (const e of es) { const a = links.find(l => l.hash === `#${e.target.id}`); if (e.isIntersecting) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); } }, { rootMargin: '-45% 0px -50%' });
for (const a of links) spy.observe($(a.hash));

// Contributions: each numbered box rides in from the left at one speed and stops. Then the 25 tests fill in, one by one.
const cells = $('#cells'); for (let i = 0; i < 25; i++) cells.append(document.createElement('i'));
const once = (el, fn) => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { o.disconnect(); if (!still && line.moving) fn(); } }, { rootMargin: '0px 0px -12%' }); o.observe(el); };
for (const b of $$('.pr-box')) once(b.closest('li'), () => {
  const i = [...$('#prs').children].indexOf(b.closest('li')), d = b.offsetWidth + 4;
  b.animate([{ transform: `translateX(${-d}px)` }, { transform: 'none' }], { duration: d * 5, delay: i * 160, fill: 'backwards', easing: 'linear' });
});
once(cells, () => [...cells.children].forEach((c, i) => c.animate([{ background: 'var(--panel-2)' }, { background: 'var(--panel-2)' }], { duration: 60 + i * 55 })));

// The messages between the runtime and /dev/plc: one second on screen for each 10 ms scan
const wIn = $('.w-in'), wOut = $('.w-out');
let msg = 0;
function drawFlow(dt) {
  const live = line.scanning && !still;
  if (live) msg = (msg + dt / 1000) % 1;
  const a = msg < 0.5, k = a ? msg * 2 : msg * 2 - 1;
  wIn.toggleAttribute('data-go', live && a); wOut.toggleAttribute('data-go', live && !a);
  wIn.style.setProperty('--p', (1 - k).toFixed(3)); wOut.style.setProperty('--p', k.toFixed(3));
  say('motor', line.motor ? 'On' : 'Off'); say('gate', line.gate ? 'Open' : 'Closed');
}
function drawStrip({ belt, boxes, el }) {
  const s = line.pos * 1.2, w = el.clientWidth, n = w < 720 ? 2 : 4, span = w + 120;
  belt.style.transform = `translateX(${(s % 60).toFixed(1)}px)`;
  boxes.forEach((b, i) => { b.hidden = i >= n; b.style.transform = `translateX(${((s + i * span / n + i * i * 23) % span - 60).toFixed(1)}px)`; });
}

// The loop
const perf = { n: 0, ms: 0 };
let prev = performance.now(), gateWas = null;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = now - prev, dt = Math.min(raw, 50); prev = now;
  if (!started && (sceneFailed || still || scene?.assembled || vis.hero === false)) { started = true; showPhase(); }
  if (started && (!still || line.phase === 'safe')) line.step(dt);
  const active = line.moving && !still || now < wake || line.phase === 'safe';
  if (started) scene?.skipBuild();
  if (vis.hero && scene) {
    if (scene.draw(now, dt) && raw < 250) { perf.n += 1; perf.ms += raw; }
    if (scene.assembled) root.classList.add('built');
    if (perf.n >= 90) { if (perf.ms / perf.n > 21) scene.easeOff(); perf.n = perf.ms = 0; }
  }
  if (gateWas !== line.gate) $('#stage').dataset.gate = (gateWas = line.gate) ? 'open' : 'closed';
  if (vis.hero && heroPlan && active) heroPlan.draw(now, dt, still);
  if (vis.times) times.draw(now, still);
  if (vis.scans) scans.draw(now, still);
  if (vis.bench && active) { plan.draw(now, dt, still); ladder.draw(); }
  if (active) for (const [k, p] of small) if (vis[k]) p.draw(now, dt, still);
  if (vis.flow && (active || line.scanning)) drawFlow(dt);
  if (active) strips.forEach((s, i) => vis[`strip${i}`] && drawStrip(s));
}
addEventListener('resize', () => { scene?.resize(); times.layout(); scans.layout(); if (line.program === 'gate_position') ladder.relax(); poke(); });
showPhase(); setStill(still); if (still) pose();
requestAnimationFrame(frame);

// The 3D line loads after the words are on screen. Without WebGL, the flat drawing takes its place.
await document.fonts.load('700 20px "Barlow Semi Condensed"').catch(() => {});
document.fonts.load('15px "B612"').then(() => { times.layout(); poke(); }).catch(() => {});
// The line sits below the shop floor, so its 3D (and three.js) loads after the page has loaded, once the line comes
// within half a screen of view
if (document.readyState !== 'complete') await new Promise(go => addEventListener('load', go, { once: true }));
await new Promise(go => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { o.disconnect(); go(); } }, { rootMargin: '50% 0px' }); o.observe($('#stage')); });
try {
  const { createScene } = await import('./scene.js');
  scene = createScene($('#gl'), $$('.tag'), line, { still });
  scene.resize(); root.classList.add('ready');
  new ResizeObserver(() => scene.resize()).observe($('#stage'));
} catch (e) {
  scene = null; sceneFailed = true; $('#gl').hidden = $('#tags').hidden = true; $('#plan-hero').hidden = false;
  heroPlan = createPlan($('#plan-hero'), line); poke();
}
