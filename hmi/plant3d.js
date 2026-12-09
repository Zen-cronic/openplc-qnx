// 3D plant view: conveyor 1 as a 3D scene (contract: CONTRACT.md, "3D plant view").
//
// This file turns a state document into words and starts the page. plant3d-feed.js decides which document the picture
// shows, plant3d-scene.js moves the parts, plant3d-machine.js holds the models and plant3d-light.js draws the light.
//
// Data source, as on the operator screen: the controller's event stream, or on localhost the scripted run in mock.js
// (?live=1 and ?mock=1 override). ?example=running|terminated|waiting holds one payload recorded on the VM.
// ?replay=<name> plays a recording of the event stream from recordings/.
import { openFeed } from './plant3d-feed.js';
import { createScene } from './plant3d-scene.js';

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
const PLANT_LABEL = { sim: 'Simulated line', bench: 'Simulated belt, real outputs', pi: '' };

// What is happening, as on the operator screen
function momentOf(s) {
  if (s.supervisor.state === 'SAFE_STATE' && s.plc.state === 'RUNNING' && !s.belt.running && /until start/i.test(s.supervisor.last_event)) return 'waiting-start';
  if (s.supervisor.state === 'SAFE_STATE' || s.plc.state === 'FAULT') return 'safe-state';
  if (s.supervisor.state === 'RESTARTING') return 'restarting';
  if (s.plc.state === 'TRANSITIONING') return 'switching';
  return s.plc.state === 'STOPPED' ? 'stopped' : 'running';
}

// The stop, the controller coming back, and Start, from the controller's own event log. Times count from the stop.
function storyOf(s) {
  const last = [...s.events].reverse().find(e => /link to \/dev\/plc closed|Runtime stopped/i.test(e.text));
  if (!last) return {};
  const stop = s.events.find(e => /link to \/dev\/plc closed/i.test(e.text) && e.t_ms <= last.t_ms && last.t_ms - e.t_ms < 1000) || last;
  const back = s.events.find(e => e.t_ms > stop.t_ms && /^Runtime restarted\. Outputs held/i.test(e.text));
  const start = back && s.events.find(e => e.t_ms > back.t_ms && /Start pressed|pressed Start|Outputs released/i.test(e.text));
  const since = e => e && `${((e.t_ms - stop.t_ms) / 1000).toFixed(1)} s`;
  return { stop, back, start, stopAt: since(stop), backAt: since(back), startAt: since(start) };
}

const AFTER_START_MS = 5000, RESULT_MS = 2500, CHANGED_MS = 3000;
function wordsFor(s) {
  const moment = momentOf(s), story = storyOf(s), out = { moment, level: 'none', word: '', line: '', steps: [], miss: null };
  const stopStep = [story.stopAt, 'Controller stopped. Outputs safe.'], backStep = [story.backAt, 'Controller back. Belt stays stopped.'];
  if (moment === 'safe-state' || moment === 'restarting') {
    Object.assign(out, { level: 'alarm', word: 'Controller stopped', line: `Outputs safe. ${s.belt.running ? 'Motor on' : 'Motor off'}, gate ${s.gate.cmd === 'divert' ? 'open' : 'closed'}.`, steps: [['Next', 'Belt stays stopped until Start.']] });
  } else if (moment === 'waiting-start') {
    Object.assign(out, { level: 'info', word: 'Waiting for Start', steps: [...(story.back ? [stopStep, backStep] : []), ['Next', 'Press Start on the operator screen.']] });
  } else if (moment === 'running') {
    const last = s.boxes.filter(b => b.fired_at_mm != null && b.result !== 'pending').at(-1);
    out.word = 'Running'; out.line = s.belt.running ? 'The belt is moving.' : 'The belt is stopped.';
    // The pause for a program change is too short to read, so its note stays for CHANGED_MS after it ends, in the past
    // tense. The plant's own event says whether the belt kept moving. A newer box result ends it sooner.
    const changed = [...s.events].reverse().find(e => /^Program changed\./.test(e.text));
    const recentChange = changed && s.t_ms >= changed.t_ms && s.t_ms - changed.t_ms < CHANGED_MS
      && !s.events.some(e => e.t_ms > changed.t_ms && /^Box \d+ (diverted|missed|passed)/.test(e.text));
    if (story.start && s.t_ms - story.start.t_ms < AFTER_START_MS) Object.assign(out, { line: '', steps: [stopStep, backStep, [story.startAt, 'Start pressed. Belt running.']] });
    else if (recentChange) out.line = /belt kept moving/i.test(changed.text) && s.belt.running ? 'Program changed. Belt kept moving.' : 'Program changed.';
    else if (last && last.result === 'missed') {
      const off = Math.round(last.fired_at_mm - cfg.sensor_to_gate_mm);
      Object.assign(out, { level: 'warn', word: `Box ${last.id} missed`, line: `The gate opened ${Math.abs(off)} mm too ${off < 0 ? 'early' : 'late'}.`, miss: last.fired_at_mm });
    } else if (last && s.events.some(e => s.t_ms - e.t_ms < RESULT_MS && e.text.startsWith(`Box ${last.id} diverted`))) out.line = `Box ${last.id} diverted. Gate on target.`;
  } else {
    out.word = moment === 'switching' ? 'Loading a program' : 'Program paused'; out.line = s.belt.running ? 'The belt keeps moving.' : 'The belt is stopped.';
  }
  return out;
}

// The rung that sets the gate output. gate.cmd is the output after the safe latch, so it equals the rung's coil only while
// nothing overrides the outputs. Then an open gate means every contact on the rung is on, and the whole rung is lit.
const RULE = { gate_position: () => `Opens the gate after ${cfg.sensor_to_gate_mm} mm of belt travel`, gate_time: () => 'Opens the gate 1.5 s after a box arrives' };
let lastProgram = '';   // a stopped controller reports no program, so its rung stays in view, unlit
function rungFor(s, moment) {
  const running = s.plc.state === 'RUNNING', program = running ? s.plc.program : '';
  if (program) lastProgram = RULE[program] ? program : '';
  const shown = { program: lastProgram, power: moment === 'running' && s.gate.cmd === 'divert', name: PROGRAMS[program] || program, text: '' };
  if (program) shown.text = moment === 'waiting-start' ? 'Program runs. Motor and gate wait for Start.' : RULE[program]?.() || '';
  else if (moment === 'switching' || moment === 'stopped') shown.name = 'Loading a program';
  else Object.assign(shown, { name: 'No program running', text: lastProgram ? `${PROGRAMS[lastProgram]} stopped with the controller` : '' });
  return shown;
}

const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
let shown = '', look = { outline: null, miss: null };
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
  Object.assign(root.dataset, { state: words.moment, gate: s.gate.cmd === 'divert' ? 'open' : 'closed', motor: s.belt.running ? 'on' : 'off', arrival: s.sensors.arrival ? 'blocked' : 'clear', gateBeam: s.sensors.gate ? 'blocked' : 'clear' });
  part('v-arrival', s.sensors.arrival, 'Blocked', 'Clear'); part('v-gate', s.gate.cmd === 'divert', 'Open', 'Closed'); part('v-motor', s.belt.running, 'On', 'Off');
  $('rung').dataset.program = rung.program; $('rung').dataset.power = rung.power ? 'on' : 'off'; $('rung-name').textContent = rung.name; $('rung-text').textContent = rung.text;
  document.querySelector('[data-part="miss"]').hidden = words.miss == null;
  look = { outline: words.level === 'alarm' ? T.alarm : words.level === 'info' ? T.info : null, miss: words.miss };
}

// Labels point at their part
const LEAD = { arrival: 34, gate: 42, motor: 28, miss: -300 };
const tags = [...document.querySelectorAll('.tag')];
function placeTags(scene, u) {
  for (const t of tags) {
    if (t.hidden) continue;
    const part = t.dataset.part, lead = LEAD[part] * u, p = scene.place(part);
    t.style.setProperty('--lead', `${Math.abs(lead)}px`);
    t.style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y - lead).toFixed(1)}px) translate(${part === 'miss' ? '-92%, 0' : '-50%, -100%'})`;
    t.style.visibility = p.x < 40 * u || p.x > innerWidth - 40 * u || p.y < 40 * u || p.y > innerHeight - 40 * u ? 'hidden' : 'visible';
  }
}

// ?camera=follow: the camera holds still while everything stops, moves in on the gate and the motor, and stays there
// until Start is pressed and the next box has passed the gate. It changes nothing on the line, and a person's own choice
// of view ends it. Off by default, so the only thing that moves in the picture is the line, and off with reduced motion.
const HOLD_MS = 700, AFTER_BOX_MS = 1500, GIVE_UP_MS = 6000;
function createFollow(go) {
  let close = false, held = 0, since = 0, after = 0;
  return (s, moment, dt) => {
    if (moment === 'running' ? close : moment === 'switching' || moment === 'stopped') {
      const { start } = storyOf(s), passed = start && s.events.some(e => e.t_ms > start.t_ms && /^Box \d+ (diverted|missed|passed)/.test(e.text));
      since += dt; after = passed ? after + dt : 0; held = 0;
      if (close && (after > AFTER_BOX_MS || since > GIVE_UP_MS)) { close = false; go('line'); }
    } else if (moment !== 'running') { held += dt; since = after = 0; if (!close && held > HOLD_MS) { close = true; go('outputs'); } } else held = 0;
  };
}

// One length unit for words and labels: 1/1920 of a 16:9 frame, so 960x540 is exactly half of 1920x1080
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
  let feed;
  try { feed = await openFeed(q, { film, onConfig: c => Object.assign(cfg, c) }); } catch (e) { say({ level: 'none', word: 'Nothing to show', line: `There is ${e.message}.`, steps: [] }); return; }
  root.dataset.plant = cfg.plant; $('plant-label').textContent = PLANT_LABEL[cfg.plant] ?? '';
  if (feed.recordedAt) $('recording').textContent = `Recording from ${new Date(feed.recordedAt).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}`;

  await Promise.all(['600 32px "Barlow Semi Condensed"', '700 96px "Barlow Semi Condensed"', '400 30px "B612"', '700 30px "B612"'].map(f => document.fonts.load(f)));
  let scene = null;
  try { scene = createScene($('view'), cfg, T, { samples: Number(q.get('samples')) || 6, reduced, film }); } catch { root.dataset.no3d = ''; $('no3d').hidden = false; }
  $('view').addEventListener('webglcontextrestored', () => location.reload());

  const setView = v => { scene?.setView(v); root.dataset.view = v; for (const b of $('views').children) b.setAttribute('aria-pressed', String(b.dataset.view === v)); };
  let follow = q.get('camera') === 'follow' && !reduced ? createFollow(setView) : null;
  $('views').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { follow = null; setView(b.dataset.view); } });
  if (q.has('view')) setView(q.get('view'));

  let had = false;
  function frame(dt) {
    feed.advance(dt);
    const v = feed.view, link = feed.link;
    if (!v && had) { scene?.clear(); shown = ''; }
    had = !!v; if (root.dataset.link !== link) root.dataset.link = link; root.dataset.frames = feed.count;
    if (link === 'stale') { if (shown !== link) { shown = link; root.dataset.state = link; say({ level: 'stale', word: 'No data', line: 'The controller has not answered for 3 s. This picture is out of date.', steps: [] }); } }
    else if (v) { showState(v.doc, T); follow?.(v.doc, root.dataset.state, dt); root.dataset.boxesOnBelt = v.doc.boxes.filter(b => (b.lane || 'belt') === 'belt').length; }
    if (!scene) return;
    const moved = scene.draw(v, look, dt); placeTags(scene, unit);
    root.dataset.clean = !moved && scene.light.clean ? '1' : '0';
  }
  window.plant3d = { step: frame, setView, feed, scene };
  if (film) { frame(0); return; }
  // A slower graphics chip gets fewer light samples per frame, so the picture keeps up with the line
  let last = performance.now(), slow = 0;
  const loop = now => {
    const dt = now - last; last = now; frame(Math.min(100, dt));
    slow = Math.max(0, slow + (dt > 22 ? 1 : -0.25));
    if (slow > 12 && !q.has('samples') && scene && scene.light.samples > 4) { scene.light.samples -= 2; slow = 0; }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
main();
