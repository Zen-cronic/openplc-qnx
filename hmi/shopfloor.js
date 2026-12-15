// Floor view: conveyor 1 among ten machines that other people's OpenPLC programs run.
//
// Conveyor 1 comes from its state documents, as in the 3D view (plant3d-feed.js): a recording of the event stream by
// default (?replay=<name>), the controller's own stream with ?live=1. Every other machine plays its program's recording
// (shopfloor-replay.js). Page options: ?film=1 (frame by frame, window.floor.step), ?samples=N, ?view=floor|line|...,
// ?tour=0 to start on the whole floor without the opening and the tour, ?t=<s> where the conveyor 1 recording starts,
// ?pixels=<0.6 to 1> to hold the share of pixels drawn instead of lowering it on a slow graphics chip, ?bake=<samples>,<map>
// for quicker, softer floor shadows, ?embed=1 inside another page (no title plate or credits, the page shows its own).
// ?stations=0 omits the front row for older films. ?frame=hero fixes the landing page's whole-floor composition.
// ?select=<part>, ?overview=1 and ?record=<key> open the floor's paperwork without a camera move.
// French (fr-CA) with ?lang=fr, or when <html lang> is French: every text goes through tr() (i18n.js) where it is shown.
// Embedded, the page can send { floor: 'pause' } and { floor: 'play' }, and hears { floor: 'drawn' } after the first frame.
import './i18n.js';
import { openFeed } from './plant3d-feed.js';
import { createWords } from './plant3d-words.js';
import { createFloorScene } from './shopfloor-scene.js';
import { loadRecording, loadStations, replayOf } from './shopfloor-replay.js';

const $ = id => document.getElementById(id);
const { tr, href, on: french } = globalThis.HMI_I18N;
globalThis.HMI_I18N.page();
for (const a of document.querySelectorAll('#no3d a')) a.href = href(a.getAttribute('href'));
const q = new URLSearchParams(`${location.search.slice(1)}&${location.hash.slice(1)}`);
const root = $('plant3d');
const film = q.get('film') === '1', embed = q.get('embed') === '1', heroFrame = q.get('frame') === 'hero';
const interactive = !heroFrame && !(embed && parent !== window);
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

// The tour: the camera rests on Conveyor 1, then the four stations, then the other machines, and ends on the whole floor
const MOVE_MS = 900, REST_MS = 1300;
const TOUR = ['garage', 'sorting', 'semaforo', 'packaging', 'tank', 'inspection', 'centrifuge', 'conveyor', 'startup', 'elevator', 'controller'];

const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, ...(cls ? { className: cls } : {}) });

// Conveyor 1's words, as in the 3D view
let shown = '', look = { outline: null, miss: null }, lineTag = null;
function say(words) {
  root.dataset.level = words.level; $('status-word').textContent = tr(words.word, 'state'); $('status-line').textContent = tr(words.line);
  $('steps').replaceChildren(...words.steps.map(([when, what], i, all) => { const li = document.createElement('li'); li.append(el('span', tr(when)), el('span', tr(what))); li.className = i === all.length - 1 ? 'now' : words.level === 'none' ? 'past' : ''; return li; }));
}
function showState(s, T) {
  const words = wordsFor(s), rung = rungFor(s, words.moment);
  const part = (id, on, yes, no) => { $(id).textContent = tr(on ? yes : no); $(id).toggleAttribute('data-on', on); };
  const key = JSON.stringify([words, rung, s.sensors, s.gate.cmd, s.belt.running]);
  if (key === shown) return;
  shown = key; say(words);
  if (lineTag && !heroFrame) { lineTag.querySelector('.mtag-name').textContent = tr(`Conveyor 1: ${words.word}`); lineTag.dataset.level = words.level; }
  Object.assign(root.dataset, { state: words.moment, gate: s.gate.cmd === 'divert' ? 'open' : 'closed', motor: s.belt.running ? 'on' : 'off' });
  part('v-arrival', s.sensors.arrival, 'Blocked', 'Clear'); part('v-gate', s.gate.cmd === 'divert', 'Open', 'Closed'); part('v-motor', s.belt.running, 'On', 'Off');
  $('rung').dataset.program = rung.program; $('rung').dataset.power = rung.power ? 'on' : 'off'; $('rung-name').textContent = tr(rung.name); $('rung-text').textContent = tr(rung.text);
  look = { outline: words.level === 'alarm' ? T.alarm : words.level === 'info' ? T.info : null, miss: null };
}

const SVG = 'http://www.w3.org/2000/svg';
function machineTags(scene) {
  const tags = new Map();
  const machines = el('div', '', 'machine-tags');
  $('mtags').append(machines);
  const add = (key, name) => {
    const title = tr(name);
    const t = el(interactive ? 'button' : 'a', '', 'mtag');
    t.dataset.part = key;
    t.setAttribute('aria-label', title);
    if (interactive) t.type = 'button';
    else { t.href = href(`./?select=${key}`); t.target = '_top'; }
    t.append(el(interactive ? 'span' : 'h2', title, 'mtag-name'));
    machines.append(t); tags.set(key, t); return t;
  };
  if (!heroFrame) {
    for (const mach of scene.machines) add(mach.program, mach.name);
    add('controller', 'Controller');
  }
  for (const { program, record } of scene.stations) {
    const tag = add(program, record.name);
    tag.dataset.station = '';
    if (heroFrame) tag.append(el('p', tr(record.hero), 'mtag-hero'));
  }
  const line = add('line', 'Conveyor 1');
  if (heroFrame) line.append(el('p', tr('Our sorting line'), 'mtag-hero'));
  return tags;
}

// The station names are wider than their models. Both whole-floor views share a
// caption row and a fine leader from each base.
function heroLabels(scene, tags) {
  const row = el('div', '', 'station-tags'), leaders = document.createElementNS(SVG, 'svg');
  leaders.setAttribute('class', 'station-leaders'); leaders.setAttribute('aria-hidden', 'true');
  const plates = scene.stations.map(({ program }) => {
    const node = tags.get(program), line = document.createElementNS(SVG, 'line');
    row.append(node); leaders.append(line);
    return { program, node, line };
  });
  $('mtags').append(leaders, row);
  function position() {
    if (scene.view !== 'floor' || !scene.settled || root.dataset.built !== '1') return;
    for (const { program, node, line } of plates) {
      const p = scene.place(program, true), rect = node.getBoundingClientRect();
      line.setAttribute('x1', p.x); line.setAttribute('y1', p.y);
      line.setAttribute('x2', rect.x + rect.width / 2); line.setAttribute('y2', rect.top);
    }
  }
  const observer = new ResizeObserver(position);
  observer.observe(row);
  row.addEventListener('scroll', position);
  return position;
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
  if (interactive) root.dataset.interactive = '';
  if (heroFrame) root.dataset.frame = 'hero';
  const css = getComputedStyle(root), token = n => css.getPropertyValue(n).trim();
  const T = {
    page: token('--page'), panel: token('--panel'), band: token('--band'), onBand: token('--on-band'), ink: token('--ink'),
    alarm: token('--alarm'), warn: token('--warn'), info: token('--info'), box: token('--box'), lamp: token('--lamp'),
    white: token('--white'), outside: token('--outside'), beam: token('--beam'), lensOff: token('--lens-off'),
    wearDark: token('--wear-dark'), wearLight: token('--wear-light'), wearClear: token('--wear-clear'),
    dirt: token('--dirt'), tyres: token('--tyres'), joint: token('--joint'),
    beltLight: token('--belt-light'), beltDark: token('--belt-dark'),
    get select() { return token('--select'); },
  };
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
  if (feed.recordedAt) $('recording').textContent = tr('A recorded run of the controller');
  else root.querySelector('.replay').hidden = true;

  await Promise.all(['600 32px "Barlow Semi Condensed"', '700 96px "Barlow Semi Condensed"', '400 30px "B612"', '700 30px "B612"'].map(f => document.fonts.load(f)));
  let scene = null;
  try { scene = createFloorScene($('view'), cfg, T, { samples: Number(q.get('samples')) || (film ? 8 : 2), reduced, film, replays: recs, records, heroFrame, interactive, bake: bakeOptions() }); } catch (e) { console.error(e); root.dataset.no3d = ''; $('no3d').hidden = false; return; }
  $('view').addEventListener('webglcontextrestored', () => location.reload());
  const tags = machineTags(scene); lineTag = tags.get('line'); shown = '';
  const linkStations = records ? heroLabels(scene, tags) : null;
  const stationViews = scene.stations.map(s => s.program);
  const route = ['line', ...stationViews, ...TOUR, 'floor'].filter(v => scene.views.includes(v));
  const count = Object.keys(recs).length;
  // The title plate already says what the machines and stations are. The credits name where the programs come from.
  $('credits').replaceChildren(
    el('p', tr(`The ${count === 10 ? 'ten' : count} machines' programs are open source, from GitHub. Each card names its author and licence.`)),
    el('p', `${tr('Recorded one after another on the QNX virtual machine and played back in loops. Motion is animated.')} ${tr(feed.recordedAt ? 'Conveyor 1 replays a separate recorded run of the controller.' : 'The controller runs Conveyor 1 live.')}`),
    root.querySelector('.langs'));
  // On a tall screen the machine plates scroll above the credits, so they need its height.
  new ResizeObserver(([e]) => root.style.setProperty('--credits-h', `${Math.ceil(e.borderBoxSize[0].blockSize)}px`)).observe($('credits'));

  // Keep the standalone floor still until someone asks for the tour. Film retains
  // its opening and automatic tour. A capture option always wins over the tour.
  const initial = interactive && (q.has('view') || q.has('select') || q.has('record') || q.get('overview') === '1');
  const tourButton = $('views').querySelector('[data-tour]');
  let tour = interactive && !initial && !reduced && (q.get('tour') === '1' || (film && !q.has('tour')));
  let t = tour || (!initial && !reduced && q.get('tour') === 'off') ? 0 : 1e6;
  let step = 0, restUntil = scene.buildEnd + 900, onArrival = null;
  let cards, loading, request = 0;
  function stopTour() {
    tour = false; onArrival = null;
    tourButton.setAttribute('aria-pressed', 'false');
  }
  function loadCards() {
    loading ??= import('./shopfloor-cards.js')
      .then(m => m.createCards({ root, scene, tags, setView, stopTour, time: () => t, mark }))
      .then(ui => { cards = ui; })
      .catch(error => { loading = null; console.warn(error); });
    return loading;
  }
  function mark(id) {
    scene.select(id);
    for (const [key, node] of tags) node.toggleAttribute('data-selected', key === id);
    root.dataset.clean = '0';
    // Film has no animation loop. A pick or dismissal between steps still
    // needs a frame at the same replay time, including choices in the dialog.
    if (film && window.floor) queueMicrotask(() => frame(0));
  }
  // A second pick, or Escape, can arrive before the files for the first pick.
  async function choose(id, overview = false) {
    const ticket = ++request;
    if (!id && !overview) { cards?.clear(); return; }
    if (!cards) await loadCards();
    if (!cards || ticket !== request) return;
    if (overview) cards.openOverview();
    else cards.select(id);
  }
  function setView(v, ms) {
    if (!scene.views.includes(v) || !interactive) return;
    request++;
    scene.setView(v, ms); root.dataset.view = v; root.dataset.focus = v === 'floor' ? '' : v;
    root.toggleAttribute('data-station', stationViews.includes(v));
    for (const b of $('views').querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === v));
    onArrival = v !== 'floor' && v !== root.dataset.selected ? v : null;
    cards?.viewChanged();
    if (onArrival && !cards) loadCards();
  }
  tourButton.setAttribute('aria-pressed', String(tour));
  function runTour() {
    if (!tour || t < restUntil || !scene.settled) return;
    if (step >= route.length) { stopTour(); return; }
    cards?.clear(false);
    setView(route[step], MOVE_MS); step += 1; restUntil = t + MOVE_MS + REST_MS;
  }

  if (interactive) {
    const canvas = $('view'), plates = $('mtags');
    let hovered;
    function hover(id) {
      if (id === hovered) return;
      tags.get(hovered)?.removeAttribute('data-hover');
      hovered = id;
      tags.get(id)?.setAttribute('data-hover', '');
      canvas.toggleAttribute('data-pick', !!id);
    }
    const pick = e => scene.pick(e.clientX, e.clientY);
    canvas.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') hover(pick(e)); });
    canvas.addEventListener('pointerleave', () => hover(null));
    canvas.addEventListener('click', e => { stopTour(); choose(pick(e)); });
    plates.addEventListener('focusin', loadCards);
    if (matchMedia('(hover: none)').matches) $('plant-label').textContent = tr('Tap a machine.');
    root.querySelector('[data-open-line]').addEventListener('click', () => { stopTour(); cards?.clear(false); setView('line'); });
    plates.addEventListener('click', e => {
      const plate = e.target.closest('.mtag');
      if (plate) { stopTour(); choose(plate.dataset.part); }
    });
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && !cards?.modal) { stopTour(); choose(null); }
    });
    $('views').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      stopTour();
      if (b.hasAttribute('data-overview')) { choose(null, true); return; }
      cards?.clear(false);
      if (b.hasAttribute('data-tour')) {
        tour = true; step = 0; restUntil = t + 300;
        tourButton.setAttribute('aria-pressed', 'true');
        loadCards(); setView('floor');
      } else setView(b.dataset.view);
    });
  }

  const placeTag = (node, p, lead) => {
    node.style.setProperty('--lead', `${Math.abs(lead)}px`);
    node.style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y - lead).toFixed(1)}px) translate(-50%, -100%)`;
    node.style.visibility = p.behind || p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight ? 'hidden' : 'visible';
  };
  // On a phone the French names are too wide to stand side by side, so the motor's hangs higher, and a wide name at
  // the left edge moves in
  const inside = (node, p) => (french ? { ...p, x: Math.max(p.x, Math.min(node.offsetWidth / 2 + 8, p.x + 60)) } : p);
  const partTags = [...document.querySelectorAll('#tags .tag')], LEAD = { arrival: 34, gate: 42, motor: 28 };

  let had = false, placePlates = true;
  addEventListener('resize', () => { placePlates = true; });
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
    root.toggleAttribute('data-moving', !scene.settled);
    if (scene.view !== 'floor' || !scene.settled) placePlates = true;
    else if (placePlates && t >= scene.buildEnd) {
      placePlates = false;
      linkStations?.();
      for (const [key, node] of tags) {
        if (!node.hasAttribute('data-station')) placeTag(node, inside(node, scene.place(key)), (key === 'controller' ? 48 : 22) * unit);
      }
    }
    if (scene.settled && onArrival) {
      const id = onArrival;
      onArrival = null;
      if (cards) cards.select(id);
      else choose(id);
    }
    cards?.update(t);
    if (root.dataset.view === 'line') for (const node of partTags) placeTag(node, inside(node, scene.place(node.dataset.part)), (french && root.dataset.layout === 'tall' && node.dataset.part === 'motor' ? 96 : LEAD[node.dataset.part]) * unit);
    root.dataset.clean = !moved && scene.light.clean ? '1' : '0';
  }
  // Film captions: one line at a time, and a note when the picture plays slower than recorded
  const caption = (text, speed = '') => {
    $('caption').hidden = !text && !speed; $('caption-text').textContent = text; $('caption-text').hidden = !text;
    $('speed').textContent = speed; $('speed').hidden = !speed;
  };
  if (initial) {
    if (q.has('view')) setView(q.get('view'), 0);
    const selected = q.get('select') || onArrival;
    onArrival = null;
    if (selected || q.has('record') || q.get('overview') === '1') {
      await loadCards();
      frame(0);
      if (selected) cards?.select(selected);
      if (q.has('record')) cards?.openRecord(q.get('record'));
      else if (q.get('overview') === '1') cards?.openOverview();
    }
  }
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
