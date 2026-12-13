// Floor view: conveyor 1 among ten machines that other people's OpenPLC programs run.
//
// Conveyor 1 comes from its state documents, as in the 3D view (plant3d-feed.js): a recording of the event stream by
// default (?replay=<name>), the controller's own stream with ?live=1. Every other machine plays its program's recording
// (shopfloor-replay.js). Page options: ?film=1 (frame by frame, window.floor.step), ?samples=N, ?view=floor|line|...,
// ?tour=0 to start on the whole floor without the opening and the tour, ?t=<s> where the conveyor 1 recording starts,
// ?pixels=<0.6 to 1> to hold the share of pixels drawn instead of lowering it on a slow graphics chip, ?bake=<samples>,<map>
// for quicker, softer floor shadows, ?embed=1 inside another page (no title plate or credits, the page shows its own).
// ?stations=0 omits the front row for older films. ?frame=hero fixes the landing page's whole-floor composition.
// Embedded, the page can send { floor: 'pause' } and { floor: 'play' }, and hears { floor: 'drawn' } after the first frame.
import { openFeed } from './plant3d-feed.js';
import { createWords } from './plant3d-words.js';
import { createFloorScene } from './shopfloor-scene.js';
import { loadRecording, loadStations, replayOf } from './shopfloor-replay.js';

const $ = id => document.getElementById(id);
const q = new URLSearchParams(`${location.search.slice(1)}&${location.hash.slice(1)}`);
const root = $('plant3d');
const film = q.get('film') === '1', embed = q.get('embed') === '1', heroFrame = q.get('frame') === 'hero';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const L0 = window.HMI_CONFIG.layout, PROGRAMS = window.HMI_CONFIG.programs;
const cfg = {
  sensor_to_gate_mm: L0.gate_mm, divert_window_mm: L0.window_mm, box_len_mm: L0.box_mm, belt_len_mm: L0.belt_mm,
  infeed_mm: L0.infeed_mm, box_start_mm: L0.box_start_mm, plant: 'sim', gate_swing_ms: 0,
};
const { wordsFor, rungFor } = createWords(cfg, PROGRAMS);

// The programs on the floor, the part of each recording that plays, and how fast. The packaging test runs 625 s, most
// of it a 10-minute timer: its first 50 s hold every step. The door's first 4 s end where they began, shut. The tank,
// inspection and lift tests last 1.3 to 5.2 s, so they play slower, and their cards say so.
const PROGRAMS_ON_FLOOR = {
  packaging: { to: 2500 }, sorting: {}, garage: { to: 200 }, semaforo: {},
  tank: { rate: 0.25 }, inspection: { rate: 0.2 }, centrifuge: {}, conveyor: {}, startup: {}, elevator: { rate: 0.5 },
};
const RATE_WORDS = { 0.5: 'half', 0.25: 'a quarter of', 0.2: 'a fifth of' };

// The opening and the tour: the camera rests on each machine, then on conveyor 1 for the rest
const MOVE_MS = 900, REST_MS = 1300;
const TOUR = ['garage', 'sorting', 'semaforo', 'packaging', 'tank', 'inspection', 'centrifuge', 'conveyor', 'startup', 'elevator', 'controller'];

const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, ...(cls ? { className: cls } : {}) });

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
  if (lineTag && !heroFrame) { lineTag.querySelector('h2').textContent = `Conveyor 1: ${words.word}`; lineTag.dataset.level = words.level; }
  Object.assign(root.dataset, { state: words.moment, gate: s.gate.cmd === 'divert' ? 'open' : 'closed', motor: s.belt.running ? 'on' : 'off' });
  part('v-arrival', s.sensors.arrival, 'Blocked', 'Clear'); part('v-gate', s.gate.cmd === 'divert', 'Open', 'Closed'); part('v-motor', s.belt.running, 'On', 'Off');
  $('rung').dataset.program = rung.program; $('rung').dataset.power = rung.power ? 'on' : 'off'; $('rung-name').textContent = rung.name; $('rung-text').textContent = rung.text;
  look = { outline: words.level === 'alarm' ? T.alarm : words.level === 'info' ? T.info : null, miss: null };
}

// A small chart of every output over the whole recording, for the programs too short or sparse to move a machine:
// one row per output, on and off as a step line, a number as a step line on its own scale, and a mark at the scan that
// is playing.
const SVG = 'http://www.w3.org/2000/svg';
function trendChart(replay, rows) {
  const W = 560, LABEL = 190, BIT = 26, NUM = 64, GAP = 8, x = i => LABEL + (W - LABEL) * i / replay.scans;
  const svg = document.createElementNS(SVG, 'svg'), node = (tag, attrs, parent = svg) => { const n = document.createElementNS(SVG, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
  let y = 4;
  for (const [label, name, kind, range] of rows) {
    const h = kind === 'num' ? NUM : BIT, pts = [], lo = range?.[0] ?? 0, hi = range?.[1] ?? 1;
    const fy = v => y + h - 4 - (h - 8) * (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo);
    let off = false;
    for (let i = 0; i < replay.scans; i++) { const v = Number(replay.atScan(i)(name)); if (v > hi || v < lo) off = true; const py = fy(kind === 'bit' ? (v ? 1 : 0) : v); if (i) pts.push(`H${x(i).toFixed(1)}`); pts.push(`${i ? 'V' : `M${x(0)} `}${py.toFixed(1)}`); }
    pts.push(`H${W}`);
    node('line', { x1: LABEL, x2: W, y1: y + h - 4, y2: y + h - 4, class: 'base' });
    node('path', { d: pts.join(''), class: 'trace' });
    const t = node('text', { x: 0, y: y + h / 2 + 7 }); t.textContent = label;
    if (kind === 'num') { const a = node('text', { x: LABEL - 8, y: y + 14, class: 'scale' }); a.textContent = off ? `${hi}+` : String(hi); const b = node('text', { x: LABEL - 8, y: y + h - 4, class: 'scale' }); b.textContent = String(lo); }
    y += h + GAP;
  }
  const secs = replay.span_ms / 1000, axis = node('text', { x: W, y: y + 18, class: 'axis' });
  axis.textContent = `${secs < 10 ? secs.toFixed(1) : Math.round(secs)} s recorded`;
  const a0 = node('text', { x: LABEL, y: y + 18, class: 'axis start' }); a0.textContent = '0 s';
  const cursor = node('line', { x1: 0, x2: 0, y1: 0, y2: y, class: 'cursor' });
  svg.setAttribute('viewBox', `0 0 ${W} ${y + 26}`); svg.setAttribute('class', 'trend'); svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Outputs over the ${secs.toFixed(1)} s recording: ${rows.map(r => r[0]).join(', ')}`);
  svg.at = scan => cursor.setAttribute('transform', `translate(${x(scan).toFixed(1)} 0)`);
  return svg;
}

// How a replay plays: its loop, and its speed when slower than real
function playLine(r) {
  const loop = r.loop_ms / 1000, l = `${loop < 10 ? loop.toFixed(1) : Math.round(loop)} s`;
  return r.rate === 1 ? `Plays in a loop of ${l}.` : `Plays at ${RATE_WORDS[r.rate] ?? `${r.rate} times`} real speed, in a loop of ${l}.`;
}

// One label per machine: its name over the whole floor, and the program, its author and what it is doing when the
// camera rests on it
function machineTags(scene, recs) {
  const tags = new Map();
  const add = (key, title, lines, chart) => {
    const t = el('section', '', 'mtag'); t.dataset.part = key;
    t.append(el('h2', title)); const body = el('div', '', 'mtag-body'); body.append(...lines.map(([cls, text]) => el('p', text, cls))); t.append(body);
    const rows = el('dl', '', 'mtag-values'); body.insertBefore(rows, body.children[1] ?? null); t.rows = rows; t.values = '';
    if (chart) { body.insertBefore(chart, rows.nextSibling); t.chart = chart; }
    $('mtags').append(t); tags.set(key, t); return t;
  };
  for (const mach of scene.machines) {
    const r = recs[mach.program], d = r.doc;
    add(mach.program, mach.name, [
      ['who', `Program "${d.program}" by ${d.author}, ${d.licence} licence`],
      ['when', `Outputs recorded on QNX in a separate run from Conveyor 1. ${playLine(r)}`],
      ...(mach.drawn ? [['drawn', mach.drawn]] : []),
      ...(mach.trend ? [['drawn', 'The machine stands still. Its lamps show the outputs.']] : []),
    ], mach.trend && !heroFrame ? trendChart(r, mach.trend) : null);
  }
  add('controller', 'Controller', [['who', 'OpenPLC runtime on QNX 8.0, in a virtual machine'], ['when', 'Runs Conveyor 1 only']]);
  for (const { program, record } of scene.stations) {
    const lines = record.lines.map(line => ['who', line]);
    if (record.replay) lines.push(['when', record.replay]);
    const tag = add(program, record.name, lines);
    tag.dataset.station = '';
    if (heroFrame) tag.append(el('p', record.hero, 'mtag-hero'));
  }
  add('line', 'Conveyor 1', [['who', 'Our sorting line'], ['when', '']]);
  return tags;
}

// The station names are wider than their models. In the fixed hero give them a row below
// the equipment, with a fine leader from each base. Measure the row only when it resizes.
function heroLabels(scene, tags) {
  const row = el('div', '', 'station-tags'), leaders = document.createElementNS(SVG, 'svg');
  leaders.setAttribute('class', 'station-leaders'); leaders.setAttribute('aria-hidden', 'true');
  const plates = scene.stations.map(({ program }) => {
    const node = tags.get(program), line = document.createElementNS(SVG, 'line');
    row.append(node); leaders.append(line);
    return { program, node, line };
  });
  $('mtags').append(leaders, row);
  let width = 0, height = 0;
  return () => {
    if (width === innerWidth && height === innerHeight) return;
    width = innerWidth; height = innerHeight;
    for (const { program, node, line } of plates) {
      const p = scene.place(program, true), rect = node.getBoundingClientRect();
      line.setAttribute('x1', p.x); line.setAttribute('y1', p.y);
      line.setAttribute('x2', rect.x + rect.width / 2); line.setAttribute('y2', rect.top);
    }
  };
}

// One unit for words: 1/1920 of a 16:9 frame
let unit = 1;
function layout() {
  const tall = innerWidth < innerHeight;
  unit = tall ? innerWidth / 1000 : Math.min(innerWidth / 1920, innerHeight / 1080);
  root.dataset.layout = tall ? 'tall' : unit < 0.58 ? 'half' : 'full'; root.style.setProperty('--u', `${unit}px`);
}

// The floor's still shadows are worked out once when the page opens. ?bake=<samples>,<map size> makes that quicker and
// softer, for a page where the floor is a small part of the screen.
function bakeOptions() {
  const [samples, map] = (q.get('bake') || '').split(',').map(Number);
  return samples > 0 && map > 0 ? { samples, maps: [map, map / 2], size: Math.min(4096, map) } : {};
}

async function main() {
  layout(); addEventListener('resize', layout);
  if (film) root.dataset.film = '';
  if (embed) root.dataset.embed = '';
  if (heroFrame) root.dataset.frame = 'hero';
  const css = getComputedStyle(document.documentElement), token = n => css.getPropertyValue(n).trim();
  const T = { page: token('--page'), panel: token('--panel'), band: token('--band'), onBand: token('--on-band'), ink: token('--ink'), alarm: token('--alarm'), warn: token('--warn'), info: token('--info'), box: token('--box'), lamp: token('--lamp') };
  if (!q.has('replay') && q.get('live') !== '1') q.set('replay', 'floor-tour');
  let feed, records, recs = {};
  try {
    feed = await openFeed(q, { film, onConfig: c => Object.assign(cfg, c) });
    // A program whose recording is missing leaves its machine off the floor
    const loads = Object.entries(PROGRAMS_ON_FLOOR).map(async ([id, p]) => { try { recs[id] = replayOf(await loadRecording(id), p); } catch (e) { console.warn(e.message); } });
    if (q.get('stations') !== '0') loads.push(loadStations().then(data => { records = data; }).catch(e => console.warn(e.message)));
    await Promise.all(loads);
  } catch (e) { say({ level: 'none', word: 'Nothing to show', line: `There is ${e.message}.`, steps: [] }); return; }
  $('status-word').closest('.status').dataset.source = feed.recordedAt ? 'recording' : 'live';
  if (feed.recordedAt) $('recording').textContent = 'A recorded run of the controller';

  await Promise.all(['600 32px "Barlow Semi Condensed"', '700 96px "Barlow Semi Condensed"', '400 30px "B612"', '700 30px "B612"'].map(f => document.fonts.load(f)));
  let scene = null;
  try { scene = createFloorScene($('view'), cfg, T, { samples: Number(q.get('samples')) || (film ? 8 : 2), reduced, film, replays: recs, records, heroFrame, bake: bakeOptions() }); } catch (e) { console.error(e); root.dataset.no3d = ''; $('no3d').hidden = false; return; }
  $('view').addEventListener('webglcontextrestored', () => location.reload());
  const tags = machineTags(scene, recs); lineTag = tags.get('line'); shown = '';
  const linkStations = heroFrame && records ? heroLabels(scene, tags) : null;
  const stationViews = scene.stations.map(s => s.program);
  const route = [...TOUR, ...stationViews, 'line'].filter(v => scene.views.includes(v));
  const count = Object.keys(recs).length;
  const stationCredit = records ? " Four stations at the front show this project's own records: Modbus reads, process permissions, a kernel trace and a soak test." : '';
  $('credits').replaceChildren(
    el('p', `${count === 10 ? 'Ten' : count} machines replay open-source PLC programs from GitHub. Each card names its author and licence.${stationCredit}`),
    el('p', `Recorded one after another on the QNX virtual machine and played back in loops. Motion is animated. ${feed.recordedAt ? 'Conveyor 1 replays a separate recorded run of the controller.' : 'The controller runs Conveyor 1 live.'}`));

  // Camera: a person's choice ends the tour
  // ?tour=off plays the opening and stays on the whole floor
  let tour = !heroFrame && !['0', 'off'].includes(q.get('tour')) && !reduced, t = tour || q.get('tour') === 'off' ? 0 : 1e6, step = 0, restUntil = scene.buildEnd + 900;
  const setView = (v, ms) => {
    if (!scene.views.includes(v) || heroFrame) return;
    scene.setView(v, ms); root.dataset.view = v; root.dataset.focus = v === 'floor' ? '' : v;
    root.toggleAttribute('data-station', stationViews.includes(v));
    for (const b of $('views').querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === v));
  };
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
    if (step >= route.length) { tour = false; tourButton.setAttribute('aria-pressed', 'false'); return; }
    setView(route[step], MOVE_MS); step += 1; restUntil = t + MOVE_MS + REST_MS;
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
    if (t >= scene.buildEnd) linkStations?.();
    // Labels
    const focus = scene.settled ? root.dataset.focus : '';
    for (const [key, node] of tags) {
      if (heroFrame && key !== 'line') continue;
      node.toggleAttribute('data-open', key === focus);
      const mach = scene.machines.find(x => x.program === key);
      if (mach && key === focus) {
        const vals = mach.values(mach.replay.atScan(mach.replay.scanAt(t))), k = JSON.stringify(vals);
        if (k !== node.values) { node.values = k; node.rows.replaceChildren(...vals.flatMap(([a, b]) => [el('dt', a), el('dd', b)])); }
        node.chart?.at(mach.replay.scanAt(t));
      }
      // The open card sits in the top left corner, where conveyor 1's status sits on its own view
      if (key === focus) { node.style.transform = 'none'; node.style.visibility = 'visible'; }
      else placeTag(node, scene.place(key), (key === 'access' ? 44 : 22) * unit);
    }
    if (root.dataset.view === 'line') for (const node of partTags) placeTag(node, scene.place(node.dataset.part), LEAD[node.dataset.part] * unit);
    root.dataset.clean = !moved && scene.light.clean ? '1' : '0';
  }
  // Film captions: one line at a time, and a note when the picture plays slower than recorded
  const caption = (text, speed = '') => {
    $('caption').hidden = !text && !speed; $('caption-text').textContent = text; $('caption-text').hidden = !text;
    $('speed').textContent = speed; $('speed').hidden = !speed;
  };
  window.floor = { step: frame, setView, feed, scene, caption, get t() { return t; } };
  if (film) { frame(0); return; }
  // Frame pacing: when a second of frames runs slower than the screen, draw fewer pixels, down to 60 percent
  // ?pixels=1 holds the full count, for captures
  if (q.has('pixels')) scene.pixels = Number(q.get('pixels'));
  let last = performance.now(), slow = 0, frames = 0, paused = false, told = false;
  const loop = now => {
    if (paused) return;
    const dt = now - last; last = now; frame(Math.min(100, dt));
    if (!q.has('pixels') && t > scene.buildEnd + 1000) { frames += 1; if (dt > 20) slow += 1; if (frames === 60) { if (slow > 2) scene.pixels -= 0.1; frames = slow = 0; } }
    if (embed && !told) { told = true; parent.postMessage({ floor: 'drawn' }, location.origin); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // Embedded: the page pauses the floor while it is out of view or while its motion is paused, and nothing is drawn
  if (embed) addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data || !e.data.floor) return;
    if (e.data.floor === 'pause') paused = true;
    else if (e.data.floor === 'play' && paused) { paused = false; last = performance.now(); requestAnimationFrame(loop); }
  });
}
main();
