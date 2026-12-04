// 3D plant view: conveyor 1 as a 3D scene (contract: CONTRACT.md, "3D plant view").
// Every moving part is set from the newest /api/state: belt travel, each box's position and lane,
// the gate command, the motor output and the two beams. Nothing moves on a clock of its own. Between
// two state updates a position only closes the gap to the newest value and never runs past it, so
// when lineplant stops the belt the scene stops with it.
// Data source, as on the flat screen: localhost replays mock.js unless ?live=1; ?mock=1 forces the
// replay; ?example=running|terminated|waiting holds one recorded VM payload (mock.js).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const q = new URLSearchParams(location.search.slice(1) + '&' + location.hash.slice(1));
const local = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname);
const useMock = q.get('mock') === '1' || q.has('example') || (local && q.get('live') !== '1');
const root = document.getElementById('plant3d');
const statusEl = document.getElementById('status');
const labelEl = document.getElementById('plant-label');

// Line geometry: GET /api/config live, config.js in the replay. Positions are mm past the arrival beam.
const L0 = window.HMI_CONFIG.layout;
const cfg = {
  sensor_to_gate_mm: L0.gate_mm, divert_window_mm: L0.window_mm, box_len_mm: L0.box_mm, belt_len_mm: L0.belt_mm,
  infeed_mm: L0.infeed_mm, box_start_mm: L0.box_start_mm, plant: q.get('plant') || 'sim', gate_swing_ms: 0,
};

// Scene, in millimetres. x runs along the belt (0 = arrival beam), y is up, z across the belt.
const W = 80;                 // belt width
const BOX_W = 34, BOX_H = 30; // box size across the belt and up (its length is box_len_mm)
const CLEAT_PITCH = 50;       // marks on the belt, so its travel is visible
const ROLLER_R = 12;
const PADDLE_LEN = 110, PADDLE_OUT = THREE.MathUtils.degToRad(55);

const grey = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
const MAT = {
  belt: grey(0x555555), cleat: grey(0x333333), frame: grey(0x8a8a8a), box: grey(0xb0b0b0), roller: grey(0x777777),
  paddle: grey(0x9a9a9a), chute: grey(0xa5a5a5), post: grey(0x666666),
  lightOn: new THREE.MeshStandardMaterial({ color: 0x33dd55, emissive: 0x22cc44, emissiveIntensity: 1 }),
  lightOff: grey(0x3a3a3a),
  beamBlocked: new THREE.MeshStandardMaterial({ color: 0xdd3322, emissive: 0xcc2211, emissiveIntensity: 1 }),
  beamClear: new THREE.MeshStandardMaterial({ color: 0xeeeeee, transparent: true, opacity: 0.5 }),
};

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
document.getElementById('view').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd9d9d9);
const camera = new THREE.PerspectiveCamera(35, 1, 5, 20000);
const controls = new OrbitControls(camera, renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(300, 900, 600);
scene.add(sun);

const parts = {};   // meshes the state moves, filled by build()
const boxMeshes = new Map();
const boxGeo = () => new THREE.BoxGeometry(cfg.box_len_mm, BOX_H, BOX_W);

function mesh(geo, mat, x, y, z, parent = scene) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// The static line, sized from the config
function build() {
  const G = cfg.sensor_to_gate_mm, end = cfg.belt_len_mm, start = -cfg.infeed_mm, len = end - start, mid = (start + end) / 2;
  mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), grey(0xc8c8c8), mid, -160, 0);
  mesh(new THREE.BoxGeometry(len, 6, W), MAT.belt, mid, -3, 0);
  for (const z of [-(W / 2 + 4), W / 2 + 4]) mesh(new THREE.BoxGeometry(len + 30, 16, 6), MAT.frame, mid, -4, z);
  for (const x of [start + 20, end - 20]) for (const z of [-(W / 2 + 4), W / 2 + 4]) mesh(new THREE.BoxGeometry(8, 150, 8), MAT.frame, x, -87, z);

  // Rollers at both ends turn with the belt's travel
  parts.rollers = [start, end].map(x => {
    const r = mesh(new THREE.CylinderGeometry(ROLLER_R, ROLLER_R, W + 2, 20).rotateX(Math.PI / 2), MAT.roller, x, -ROLLER_R + 2, 0);
    r.add(mesh(new THREE.BoxGeometry(ROLLER_R * 2 + 1, 3, W + 3), MAT.cleat, 0, 0, 0, r));   // a mark, so a turn shows
    return r;
  });

  // Marks on the belt surface, moved by belt.pos_mm
  parts.cleats = [];
  const n = Math.ceil(len / CLEAT_PITCH) + 1;
  for (let k = 0; k < n; k++) parts.cleats.push(mesh(new THREE.BoxGeometry(4, 1.5, W - 6), MAT.cleat, 0, 0.75, 0));
  parts.cleatSpan = n * CLEAT_PITCH;

  // Break-beams: emitter and receiver posts either side, the beam between them
  parts.beams = {};
  for (const [name, x] of [['arrival', 0], ['gate', G]]) {
    for (const z of [-(W / 2 + 12), W / 2 + 12]) mesh(new THREE.BoxGeometry(8, 44, 8), MAT.post, x, 18, z);
    parts.beams[name] = mesh(new THREE.CylinderGeometry(1.5, 1.5, W + 24, 8).rotateX(Math.PI / 2), MAT.beamClear, x, 14, 0);
  }

  // Gate paddle: pivots on the far rail at the gate; home lies along the rail, divert swings across the belt
  // toward the chute on the near side
  parts.gatePivot = new THREE.Group();
  parts.gatePivot.position.set(G, 14, -(W / 2 + 2));
  scene.add(parts.gatePivot);
  mesh(new THREE.BoxGeometry(PADDLE_LEN, 26, 3).translate(PADDLE_LEN / 2, 0, 0), MAT.paddle, 0, 0, 0, parts.gatePivot);
  mesh(new THREE.CylinderGeometry(5, 5, 40, 12), MAT.post, G, 14, -(W / 2 + 2));

  // Chute beside the belt past the gate, and a bin under the belt end
  mesh(new THREE.BoxGeometry(110, 3, 70).rotateX(0.25), MAT.chute, G + 55, -24, W / 2 + 38);
  mesh(new THREE.BoxGeometry(90, 3, 110), MAT.chute, end + 50, -100, 0);

  // Motor at the drive end, and its light (belt.running)
  mesh(new THREE.BoxGeometry(50, 40, 40), MAT.frame, end - 10, -10, -(W / 2 + 30));
  mesh(new THREE.CylinderGeometry(2, 2, 40, 8), MAT.post, end - 10, 30, -(W / 2 + 30));
  parts.motorLight = mesh(new THREE.SphereGeometry(9, 20, 14), MAT.lightOff, end - 10, 55, -(W / 2 + 30));

  controls.target.set(G * 0.55, 0, 0);
  camera.position.set(G * 0.55 - 120, 420, 620);
  controls.update();
}

// State-following values. A new value starts from where the scene is now and closes the gap over
// about one update interval; it never moves past the newest value, so a stop is a stop.
let frameGap = 50, lastAt = 0;
const tracks = new Map();
function at(t, now) { return t.from + (t.to - t.from) * Math.min(1, (now - t.t0) / frameGap); }
function follow(key, value, now) {
  const t = tracks.get(key);
  const cur = t ? at(t, now) : value;
  const snap = !t || value < cur - 0.05 || value - cur > 300;   // a reset, a new box or a long gap
  tracks.set(key, { from: snap ? value : cur, to: value, t0: now, seen: now });
}
const value = (key, now) => { const t = tracks.get(key); return t ? at(t, now) : 0; };

let latest = null, frames = 0, gateAngle = 0;

const heldForStart = f => f.supervisor.state === 'SAFE_STATE' && f.plc.state === 'RUNNING' && /until start/i.test(f.supervisor.last_event || '');
function moment(f, stale) {
  if (stale) return 'stale';
  if (!f) return 'connecting';
  if (heldForStart(f) && !f.belt.running) return 'waiting-start';
  if (f.supervisor.state === 'SAFE_STATE' || f.plc.state === 'FAULT') return 'safe-state';
  if (f.supervisor.state === 'RESTARTING') return 'restarting';
  if (f.plc.state === 'TRANSITIONING') return 'switching';
  if (f.plc.state === 'STOPPED') return 'stopped';
  return 'running';
}
const STATUS = {
  connecting: 'Connecting', stale: 'No update from the controller. The scene shows the last values.',
  'waiting-start': 'Runtime back. Belt waits for Start.', 'safe-state': 'Runtime stopped. Outputs safe: motor off, gate home.',
  restarting: 'Restarting the runtime. Outputs stay safe.', switching: 'Loading a program', stopped: 'PLC paused', running: 'Running',
};
const LABEL = { sim: 'Simulated line', bench: 'Simulated belt, real outputs', pi: '' };

function onState(f, replaying) {
  const now = performance.now();
  if (!f) { latest = null; tracks.clear(); for (const m of boxMeshes.values()) scene.remove(m); boxMeshes.clear(); return; }
  if (lastAt) frameGap = Math.min(120, Math.max(30, now - lastAt));
  lastAt = now;
  latest = f;
  frames += 1;
  follow('belt', f.belt.pos_mm, now);
  for (const b of f.boxes) follow(`box:${b.id}:${b.lane || laneOf(b)}`, b.pos_mm, now);
  if (!replaying) hooks(f, false);
}

// For a payload without boxes[].lane (a build before it was added)
const laneOf = b => (b.result === 'diverted' ? 'chute' : b.pos_mm > cfg.belt_len_mm ? 'off_end' : 'belt');

function hooks(f, stale) {
  const m = moment(f, stale);
  root.dataset.state = m;
  root.dataset.link = stale ? 'stale' : f ? 'live' : 'connecting';
  root.dataset.plant = cfg.plant;
  root.dataset.frames = String(frames);
  statusEl.textContent = STATUS[m];
  labelEl.textContent = LABEL[cfg.plant] ?? '';
  if (!f) return;
  root.dataset.gate = f.gate.cmd === 'divert' ? 'open' : 'closed';
  root.dataset.motor = f.belt.running ? 'on' : 'off';
  root.dataset.arrival = f.sensors.arrival ? 'blocked' : 'clear';
  root.dataset.gateBeam = f.sensors.gate ? 'blocked' : 'clear';
  root.dataset.boxesOnBelt = String(f.boxes.filter(b => (b.lane || laneOf(b)) === 'belt').length);
}

function placeBoxes(f, now) {
  const seen = new Set();
  const G = cfg.sensor_to_gate_mm, half = cfg.box_len_mm / 2;
  for (const b of f.boxes) {
    const lane = b.lane || laneOf(b);
    seen.add(b.id);
    let m = boxMeshes.get(b.id);
    if (!m) { m = mesh(boxGeo(), MAT.box, 0, 0, 0); boxMeshes.set(b.id, m); }
    const x = value(`box:${b.id}:${lane}`, now) - half;
    if (lane === 'chute') m.position.set(Math.max(x, G + half), -8, W / 2 + 36);
    else if (lane === 'off_end') m.position.set(cfg.belt_len_mm + 50, -84, ((b.id % 3) - 1) * 30);
    else m.position.set(x, BOX_H / 2, 0);
  }
  for (const [id, m] of boxMeshes) if (!seen.has(id)) { scene.remove(m); boxMeshes.delete(id); }
}

let lastRender = performance.now();
function render() {
  const now = performance.now();
  const dt = now - lastRender;
  lastRender = now;
  const f = latest;
  if (f) {
    const pos = value('belt', now);
    const start = -cfg.infeed_mm;
    parts.cleats.forEach((c, k) => {
      const x = start + ((((k * CLEAT_PITCH + pos) % parts.cleatSpan) + parts.cleatSpan) % parts.cleatSpan);
      c.position.x = x;
      c.visible = x <= cfg.belt_len_mm;
    });
    for (const r of parts.rollers) r.rotation.z = -pos / ROLLER_R;
    // The paddle goes to the commanded side; with gate_swing_ms > 0 it takes that long, as the plant models it
    const want = f.gate.cmd === 'divert' ? PADDLE_OUT : 0;
    if (cfg.gate_swing_ms > 0) {
      const step = (PADDLE_OUT * dt) / cfg.gate_swing_ms;
      gateAngle = want > gateAngle ? Math.min(want, gateAngle + step) : Math.max(want, gateAngle - step);
    } else gateAngle = want;
    parts.gatePivot.rotation.y = -gateAngle;
    parts.motorLight.material = f.belt.running ? MAT.lightOn : MAT.lightOff;
    parts.beams.arrival.material = f.sensors.arrival ? MAT.beamBlocked : MAT.beamClear;
    parts.beams.gate.material = f.sensors.gate ? MAT.beamBlocked : MAT.beamClear;
    placeBoxes(f, now);
  }
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(render);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// Out of date after staleAfterS seconds with no state (the server sends one at least every second)
setInterval(() => {
  if (!useMock && latest && performance.now() - lastAt > window.HMI_CONFIG.staleAfterS * 1000) hooks(latest, true);
}, 500);

async function start() {
  if (!useMock) {
    try {
      const c = await (await fetch('/api/config', { cache: 'no-store' })).json();
      for (const k of Object.keys(cfg)) if (c[k] != null) cfg[k] = c[k];
    } catch (e) { /* keep config.js geometry; the state stream still drives the scene */ }
  }
  build();
  resize();
  hooks(null, false);
  requestAnimationFrame(render);
  if (useMock) { window.HmiMock.start(onState); return; }
  fetch('/api/state', { cache: 'no-store' }).then(r => r.json()).then(f => onState(f, false)).catch(() => {});
  const es = new EventSource('/api/events');
  es.addEventListener('state', e => onState(JSON.parse(e.data), false));
}
start();
