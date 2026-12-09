// Floor view: conveyor 1 among four machines that other people's OpenPLC programs run.
//
// Conveyor 1 comes from its state documents, as in the 3D view (plant3d-feed.js): a recording of the event stream by
// default (?replay=<name>), the controller's own stream with ?live=1. Every other machine plays its program's recording
// (shopfloor-replay.js). Page options: ?film=1 (frame by frame, window.floor.step), ?samples=N, ?view=floor|line|...,
// ?tour=0 to start on the whole floor without the opening and the tour, ?t=<s> where the conveyor 1 recording starts.
import { openFeed } from './plant3d-feed.js';
import { createWords } from './plant3d-words.js';
import { createFloorScene } from './shopfloor-scene.js';
import { loadRecording, replayOf } from './shopfloor-replay.js';

const $ = id => document.getElementById(id);
const q = new URLSearchParams(`${location.search.slice(1)}&${location.hash.slice(1)}`);
const root = $('plant3d');
const film = q.get('film') === '1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const L0 = window.HMI_CONFIG.layout, PROGRAMS = window.HMI_CONFIG.programs;
const cfg = {
  sensor_to_gate_mm: L0.gate_mm, divert_window_mm: L0.window_mm, box_len_mm: L0.box_mm, belt_len_mm: L0.belt_mm,
  infeed_mm: L0.infeed_mm, box_start_mm: L0.box_start_mm, plant: 'sim', gate_swing_ms: 0,
};
const { wordsFor, rungFor } = createWords(cfg, PROGRAMS);

// The programs on the floor, and the part of each recording that plays. The packaging test runs 625 s, most of it a
// 10-minute timer: its first 50 s hold every step. The door's first 4 s end where they began, shut.
const PROGRAMS_ON_FLOOR = {
  packaging: { title: 'Box packaging', to: 2500 },
  sorting: { title: 'Sorting conveyor' },
  garage: { title: 'Roll-up door', to: 200 },
  semaforo: { title: 'Crossing light' },
};

// The opening and the tour: the camera rests on each machine, then on conveyor 1 for the rest
const MOVE_MS = 900, REST_MS = 1300;
const TOUR = ['garage', 'packaging', 'semaforo', 'sorting', 'controller', 'line'];

const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, ...(cls ? { className: cls } : {}) });
const dateOf = s => { const d = new Date(s.replace(/ ([A-Z]{3,4})$/, '')); return isNaN(d) ? s : d.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }); };

// Conveyor 1's words, as in the 3D view
let shown = '', look = { outline: null, miss: null }, lineTag = null;
function say(words) {
  root.dataset.level = words.level; $('status-word').textContent = words.word; $('status-line').textContent = words.line;
  $('steps').replaceChildren(...words.steps.map(([when, what], i, all) => { const li = document.createElement('li'); li.append(el('span', when), el('span', what)); li.className = i === all.length - 1 ? 'now' : words.level === 'none' ? 'past' : ''; return li; }));
}
function showState(s, T) {
  const words = wordsFor(s), rung = rungFor(s, words.moment);
  const part = (id, on, yes, no) => { $(id).textContent = on ? yes : no; $(id).toggleAttribute('data-on', on); };
  const key = JSON.stringify([words, rung, s.sensors, s.gate.cmd, s.belt.running]);
  if (key === shown) return;
  shown = key; say(words);
  if (lineTag) { lineTag.querySelector('h2').textContent = `Conveyor 1: ${words.word}`; lineTag.dataset.level = words.level; }
  Object.assign(root.dataset, { state: words.moment, gate: s.gate.cmd === 'divert' ? 'open' : 'closed', motor: s.belt.running ? 'on' : 'off' });
  part('v-arrival', s.sensors.arrival, 'Blocked', 'Clear'); part('v-gate', s.gate.cmd === 'divert', 'Open', 'Closed'); part('v-motor', s.belt.running, 'On', 'Off');
  $('rung').dataset.program = rung.program; $('rung').dataset.power = rung.power ? 'on' : 'off'; $('rung-name').textContent = rung.name; $('rung-text').textContent = rung.text;
  look = { outline: words.level === 'alarm' ? T.alarm : words.level === 'info' ? T.info : null, miss: null };
}

// One label per machine: its name over the whole floor, and the program, its author and what it is doing when the
// camera rests on it
function machineTags(scene, recs) {
  const tags = new Map();
  const add = (key, title, lines) => {
    const t = el('section', '', 'mtag'); t.dataset.part = key;
    t.append(el('h2', title)); const body = el('div', '', 'mtag-body'); body.append(...lines.map(([cls, text]) => el('p', text, cls))); t.append(body);
    const rows = el('dl', '', 'mtag-values'); body.insertBefore(rows, body.lastChild); t.rows = rows; t.values = '';
    $('mtags').append(t); tags.set(key, t); return t;
  };
  for (const mach of scene.machines) {
    const r = recs[mach.program].doc;
    add(mach.program, mach.name, [['who', `Program "${r.program}" by ${r.author}, ${r.licence} licence`], ['when', `Outputs recorded on QNX on ${dateOf(r.recorded)}, played back here`]]);
  }
  add('controller', 'Controller', [['who', 'OpenPLC runtime on QNX 8.0, in a virtual machine'], ['when', 'Runs Conveyor 1']]);
  add('line', 'Conveyor 1', [['who', 'Our sorting line'], ['when', '']]);
  return tags;
}

// One unit for words: 1/1920 of a 16:9 frame
let unit = 1;
function layout() {
  const tall = innerWidth < innerHeight;
  unit = tall ? innerWidth / 1000 : Math.min(innerWidth / 1920, innerHeight / 1080);
  root.dataset.layout = tall ? 'tall' : unit < 0.58 ? 'half' : 'full'; root.style.setProperty('--u', `${unit}px`);
}

async function main() {
  layout(); addEventListener('resize', layout);
  if (film) root.dataset.film = '';
  const css = getComputedStyle(document.documentElement), token = n => css.getPropertyValue(n).trim();
  const T = { page: token('--page'), panel: token('--panel'), band: token('--band'), onBand: token('--on-band'), ink: token('--ink'), alarm: token('--alarm'), warn: token('--warn'), info: token('--info'), box: token('--box'), lamp: token('--lamp') };
  if (!q.has('replay') && q.get('live') !== '1') q.set('replay', 'floor-tour');
  let feed, recs = {};
  try {
    feed = await openFeed(q, { film, onConfig: c => Object.assign(cfg, c) });
    // A program whose recording is missing leaves its machine off the floor
    await Promise.all(Object.entries(PROGRAMS_ON_FLOOR).map(async ([id, p]) => { try { recs[id] = replayOf(await loadRecording(id), { to: p.to }); } catch (e) { console.warn(e.message); } }));
  } catch (e) { say({ level: 'none', word: 'Nothing to show', line: `There is ${e.message}.`, steps: [] }); return; }
  $('status-word').closest('.status').dataset.source = feed.recordedAt ? 'recording' : 'live';
  if (feed.recordedAt) $('recording').textContent = `Recording from ${dateOf(feed.recordedAt)}`;

  await Promise.all(['600 32px "Barlow Semi Condensed"', '700 96px "Barlow Semi Condensed"', '400 30px "B612"', '700 30px "B612"'].map(f => document.fonts.load(f)));
  let scene = null;
  try { scene = createFloorScene($('view'), cfg, T, { samples: Number(q.get('samples')) || (film ? 8 : 2), reduced, film, replays: recs }); } catch (e) { console.error(e); root.dataset.no3d = ''; $('no3d').hidden = false; return; }
  $('view').addEventListener('webglcontextrestored', () => location.reload());
  const tags = machineTags(scene, recs); lineTag = tags.get('line'); shown = '';
  const authors = Object.keys(PROGRAMS_ON_FLOOR).filter(id => recs[id]).map(id => `${PROGRAMS_ON_FLOOR[id].title}: "${id}" by ${recs[id].doc.author}`);
  const licences = [...new Set(Object.values(recs).map(r => r.doc.licence))].join(' and ');
  $('credits').replaceChildren(el('p', `Programs from GitHub, ${licences} licence. ${authors.join(', ')}.`), el('p', `Their outputs were recorded scan by scan on QNX 8.0 on ${dateOf(Object.values(recs)[0].doc.recorded)}. Conveyor 1 runs our own program on our OpenPLC port, ${feed.recordedAt ? `recorded on ${dateOf(feed.recordedAt)}` : 'live from the controller'}.`));

  // Camera: a person's choice ends the tour
  let tour = q.get('tour') !== '0' && !reduced, t = tour ? 0 : 1e6, step = 0, restUntil = scene.buildEnd + 900;
  const setView = (v, ms) => { scene.setView(v, ms); root.dataset.view = v; root.dataset.focus = v === 'floor' ? '' : v; for (const b of $('views').querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === v)); };
  const tourButton = $('views').querySelector('[data-tour]');
  $('views').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-tour')) { tour = true; step = 0; restUntil = t + 300; setView('floor'); } else { tour = false; setView(b.dataset.view); }
    tourButton.setAttribute('aria-pressed', String(tour));
  });
  tourButton.setAttribute('aria-pressed', String(tour));
  if (q.has('view')) { tour = false; tourButton.setAttribute('aria-pressed', 'false'); setView(q.get('view'), 0); }
  function runTour() {
    if (!tour || t < restUntil || !scene.settled) return;
    if (step >= TOUR.length) { tour = false; tourButton.setAttribute('aria-pressed', 'false'); return; }
    setView(TOUR[step], MOVE_MS); step += 1; restUntil = t + MOVE_MS + REST_MS;
  }

  const placeTag = (node, p, lead) => {
    node.style.setProperty('--lead', `${Math.abs(lead)}px`);
    node.style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y - lead).toFixed(1)}px) translate(-50%, -100%)`;
    node.style.visibility = p.behind || p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight ? 'hidden' : 'visible';
  };
  const partTags = [...document.querySelectorAll('#tags .tag')], LEAD = { arrival: 34, gate: 42, motor: 28 };

  let had = false;
  function frame(dt) {
    t += dt;
    feed.advance(dt);
    runTour();
    const v = feed.view;
    if (!v && had) { scene.clear(); shown = ''; }
    had = !!v; root.dataset.link = feed.link; root.dataset.frames = feed.count;
    if (v) showState(v.doc, T);
    const moved = scene.draw(v, look, t, dt);
    root.dataset.built = t >= scene.buildEnd ? '1' : '0';
    // Labels
    const focus = scene.settled ? root.dataset.focus : '';
    for (const [key, node] of tags) {
      node.toggleAttribute('data-open', key === focus);
      const mach = scene.machines.find(x => x.program === key);
      if (mach && key === focus) {
        const vals = mach.values(mach.replay.atScan(mach.replay.scanAt(t))), k = JSON.stringify(vals);
        if (k !== node.values) { node.values = k; node.rows.replaceChildren(...vals.flatMap(([a, b]) => [el('dt', a), el('dd', b)])); }
      }
      // The open card sits in the top left corner, where conveyor 1's status sits on its own view
      if (key === focus) { node.style.transform = 'none'; node.style.visibility = 'visible'; } else placeTag(node, scene.place(key), 22 * unit);
    }
    if (root.dataset.view === 'line') for (const node of partTags) placeTag(node, scene.place(node.dataset.part), LEAD[node.dataset.part] * unit);
    root.dataset.clean = !moved && scene.light.clean ? '1' : '0';
  }
  window.floor = { step: frame, setView, feed, scene, get t() { return t; } };
  if (film) { frame(0); return; }
  let last = performance.now();
  const loop = now => { const dt = now - last; last = now; frame(Math.min(100, dt)); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
main();
