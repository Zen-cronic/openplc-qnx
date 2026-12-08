// The conveyor on the first screen, in three.js. Every moving part is set from the line (js/line.js): belt marks and
// drums from the belt travel, boxes from their position, the paddle from the gate output, the light from the motor
// output. When the outputs go off, the next frame shows everything stopped. Only two moves have their own clock:
// the parts coming together when the page opens, and a box sliding down the chute after it has left the belt.
import * as THREE from '../vendor/three/three.module.js';

const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const ease = k => 1 - (1 - k) ** 3;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const W = 100, BELT_TOP = 110, PIVOT_X = 258, PADDLE_LEN = 120, OUT = THREE.MathUtils.degToRad(48);
const BOX_Y = 30, BOX_Z = 36, PITCH = 50;
const ASSEMBLY_MS = 1500, PART_MS = 620;

export function createScene(canvas, tags, line, { still }) {
  const C = {
    belt: css('--belt'), beltLine: css('--belt-line'), alu: css('--rule'), leg: css('--rule-strong'), band: css('--band'), ink: css('--ink'),
    panel: css('--panel'), panel2: css('--panel-2'), box: css('--box'), warn: css('--warn-fill'), alarm: css('--alarm-fill'), lamp: css('--lamp-on'), lampOff: css('--lamp-off'),
  };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  let dpr = Math.min(2, window.devicePixelRatio || 1);

  const { config: c } = line.rec;
  const X0 = -c.infeed_mm, X1 = c.belt_len_mm, LEN = X1 - X0, MID = (X0 + X1) / 2, G = c.sensor_to_gate_mm;
  const scene = new THREE.Scene();
  const std = (color, roughness = 0.7, metalness = 0.1, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const M = {
    alu: std(C.alu, 0.5, 0.12), leg: std(C.leg, 0.6, 0.12), drum: std(C.alu, 0.35, 0.5), ink: std(C.ink, 0.55, 0.15),
    band: std(C.band, 0.5, 0.1), chute: std(C.panel2, 0.5, 0.2), tote: std(C.leg, 0.75, 0.05), panel: std(C.panel, 0.8, 0.05),
    lampOff: std(C.lampOff, 0.25, 0.1), lampOn: std(C.lamp, 0.3, 0, { emissive: C.lamp, emissiveIntensity: 0.75 }),
    beam: new THREE.MeshBasicMaterial({ color: C.ink, transparent: true, opacity: 0.6 }), beamHit: new THREE.MeshBasicMaterial({ color: C.ink }),
  };

  // Light: a soft fill and one shadow-casting key from the upper left, like a shop's overhead lights
  scene.add(new THREE.HemisphereLight(C.box, C.alu, 2.9));
  const key = new THREE.DirectionalLight('#FFFFFF', 2.5);
  key.position.set(MID - 380, 1100, 620); key.target.position.set(MID, 0, 0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.6;
  Object.assign(key.shadow.camera, { left: -560, right: 620, top: 420, bottom: -420, near: 200, far: 2200 });
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight('#FFFFFF', 0.9); fill.position.set(MID + 700, 350, 500); scene.add(fill);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.ShadowMaterial({ color: C.ink, opacity: 0.24 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  // Parts come in as groups, each from the side it is mounted from
  const groups = [];
  const part = (from, at) => { const g = new THREE.Group(); g.userData = { from: new THREE.Vector3(...from), at }; scene.add(g); groups.push(g); return g; };
  const add = (g, geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
  const box = (g, sx, sy, sz, mat, x, y, z, cast) => add(g, new THREE.BoxGeometry(sx, sy, sz), mat, x, y, z, cast);

  const legs = part([0, -190, 0], 0), frame = part([-900, 0, 0], 120), belt = part([-900, 0, 0], 300), drive = part([620, 0, 0], 520);
  const gate = part([0, 150, 0], 700), beams = part([0, 150, 0], 820), chute = part([0, 0, 420], 600), bins = part([700, 0, 0], 760);

  const FRAME_H = 24, FY = BELT_TOP - 4 - FRAME_H / 2, SIDE = W / 2 + 10;
  for (const z of [-SIDE, SIDE]) { box(frame, LEN + 20, FRAME_H, 18, M.alu, MID, FY, z); box(frame, LEN + 20, 3, 1, M.leg, MID, FY, z + Math.sign(z) * 9.2, false); }
  for (const x of [X0 + 30, MID - 30, X1 - 30]) {
    for (const z of [-SIDE, SIDE]) { box(legs, 18, FY - FRAME_H / 2, 18, M.leg, x, (FY - FRAME_H / 2) / 2, z); box(legs, 34, 5, 30, M.leg, x, 2.5, z); }
    box(legs, 14, 14, W + 20, M.leg, x, 26, 0);
  }
  const LIP = 10, CX0 = 282, CX1 = 438;
  box(frame, LEN, LIP, 4, M.alu, MID, BELT_TOP + LIP / 2, -(W / 2 + 2));
  box(frame, CX0 - X0, LIP, 4, M.alu, (X0 + CX0) / 2, BELT_TOP + LIP / 2, W / 2 + 2);
  box(frame, X1 - CX1, LIP, 4, M.alu, (CX1 + X1) / 2, BELT_TOP + LIP / 2, W / 2 + 2);

  // Belt surface: one 50 mm pitch per texture repeat, moved only by the belt travel. A second texture is the
  // operator screen's red hatching for "outputs safe".
  const beltTex = safe => {
    const t = document.createElement('canvas'); t.width = 256; t.height = safe ? 512 : 32;
    const g = t.getContext('2d');
    g.fillStyle = C.belt; g.fillRect(0, 0, t.width, t.height);
    if (safe) {
      g.strokeStyle = C.alarm; g.lineWidth = 26;
      for (let k = -8; k < 12; k++) { g.beginPath(); g.moveTo(k * 64 - 20, 532); g.lineTo(k * 64 + 532, -20); g.stroke(); }
    }
    g.fillStyle = C.beltLine; g.fillRect(0, 0, 13, t.height);
    const tex = new THREE.CanvasTexture(t);
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(LEN / PITCH, 1); tex.anisotropy = 8;
    return tex;
  };
  const texRun = beltTex(false), texSafe = beltTex(true);
  box(belt, LEN, 8, W, M.ink, MID, BELT_TOP - 4.5, 0);
  const top = add(belt, new THREE.PlaneGeometry(LEN, W), new THREE.MeshStandardMaterial({ map: texRun, roughness: 0.85 }), MID, BELT_TOP, 0, false);
  top.rotation.x = -Math.PI / 2;
  const drums = [X0, X1].map(x => {
    const d = new THREE.Group(); d.position.set(x, BELT_TOP - 14, 0); belt.add(d);
    const cyl = add(d, new THREE.CylinderGeometry(14, 14, W + 6, 36), M.drum, 0, 0, 0); cyl.rotation.x = Math.PI / 2;
    for (const z of [-(W / 2 + 3.6), W / 2 + 3.6]) box(d, 22, 4, 1.2, M.ink, 0, 0, z, false);   // a mark on each end, so a turn shows
    return d;
  });

  // Gearmotor on the drive drum, and the motor light on top of it
  const MZ = -(W / 2 + 30), LX = X1 - 4;
  box(drive, 48, 52, 40, M.leg, LX, BELT_TOP - 12, MZ);
  for (const [r, l, x] of [[24, 100, LX - 74], [20, 6, LX - 127]]) add(drive, new THREE.CylinderGeometry(r, r, l, 36), M.leg, x, BELT_TOP - 26, MZ - 4).rotation.z = Math.PI / 2;
  for (let k = 0; k < 6; k++) add(drive, new THREE.CylinderGeometry(26, 26, 3, 36), M.band, LX - 40 - k * 13, BELT_TOP - 26, MZ - 4).rotation.z = Math.PI / 2;
  const LY = BELT_TOP + 24;
  box(drive, 38, 20, 34, M.leg, LX, LY, MZ);
  add(drive, new THREE.CylinderGeometry(17, 17, 7, 36), M.band, LX, LY + 13.5, MZ);
  const lamp = [add(drive, new THREE.CylinderGeometry(14, 14, 18, 36), M.lampOff, LX, LY + 26, MZ, false), add(drive, new THREE.SphereGeometry(14, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2), M.lampOff, LX, LY + 35, MZ, false)];
  lamp[1].scale.y = 0.5;

  // Gate: a servo under the far rail turns a paddle on a vertical pivot
  box(gate, 40, 38, 22, M.leg, PIVOT_X, BELT_TOP - 12, -(W / 2 + 34));
  add(gate, new THREE.CylinderGeometry(8, 8, 50, 24), M.ink, PIVOT_X, BELT_TOP + 21, -(W / 2 - 6));
  const paddle = new THREE.Group(); paddle.position.set(PIVOT_X, 0, -(W / 2 - 6)); gate.add(paddle);
  box(paddle, PADDLE_LEN, 24, 8, M.ink, PADDLE_LEN / 2, BELT_TOP + 15, 4);

  // Chute, and a bin under it. A second bin stands at the belt end for boxes that were not diverted.
  const IN = W / 2 + 4, EDGE = W / 2 + 92, CT = BELT_TOP - 5, CB = 66;
  const slope = Math.atan2(CT - CB, EDGE - IN), SL = Math.hypot(CT - CB, EDGE - IN), CXM = (CX0 + CX1) / 2;
  box(chute, CX1 - CX0, 4, SL, M.chute, CXM, (CT + CB) / 2, (IN + EDGE) / 2).rotation.x = slope;
  for (const x of [CX0, CX1]) box(chute, 4, 30, SL, M.chute, x, (CT + CB) / 2 + 12, (IN + EDGE) / 2).rotation.x = slope;
  const tote = (g, x0, x1, z0, z1, h) => {
    const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
    box(g, x1 - x0, 4, z1 - z0, M.tote, xm, 3, zm);
    for (const z of [z0, z1]) { box(g, x1 - x0, h, 4, M.tote, xm, h / 2, z); box(g, x1 - x0 + 8, 5, 8, M.leg, xm, h, z); }
    for (const x of [x0, x1]) { box(g, 4, h, z1 - z0, M.tote, x, h / 2, zm); box(g, 8, 5, z1 - z0 + 8, M.leg, x, h, zm); }
  };
  const BIN = { x0: CX0 - 4, x1: CX1 + 4, z0: EDGE - 6, z1: EDGE + 94, h: 48 }, END = { x0: X1 + 24, x1: X1 + 142, z0: -58, z1: 58, h: 60 };
  tote(bins, BIN.x0, BIN.x1, BIN.z0, BIN.z1, BIN.h);
  tote(bins, END.x0, END.x1, END.z0, END.z1, END.h);

  // Beams: sensor heads on posts on the far side. The real beams are infrared, so they are drawn as thin dark lines.
  const PZ = -(W / 2 + 26);
  const beam = (x, zFrom) => {
    box(beams, 12, BELT_TOP + 40, 12, M.alu, x, (BELT_TOP + 40) / 2, PZ);
    box(beams, 22, 20, 22, M.leg, x, BELT_TOP + 16, PZ + 12);
    const eye = box(beams, 10, 10, 2, M.panel, x, BELT_TOP + 16, PZ + 24, false);
    const ray = add(beams, new THREE.CylinderGeometry(1, 1, 1, 10), M.beam, x, BELT_TOP + 16, 0, false);
    ray.rotation.x = Math.PI / 2;
    return hit => {
      const zTo = hit ? -BOX_Z / 2 : W / 2 + 5, r = hit ? 3 : 1.5;
      ray.scale.set(r, zTo - zFrom, r); ray.position.z = (zFrom + zTo) / 2;
      ray.material = hit ? M.beamHit : M.beam; eye.material = hit ? M.ink : M.panel;
    };
  };
  const rays = [[0, beam(0, -(W / 2 + 5))], [G, beam(G, -30)]];

  // Boxes: numbered on top. White on the belt, ink when diverted, yellow when missed, as on the operator screen.
  const geo = new THREE.BoxGeometry(c.box_len_mm, BOX_Y, BOX_Z);
  const looks = { pending: [C.box, C.ink], passed: [C.box, C.ink], diverted: [C.ink, C.box], missed: [C.warn, C.ink] };
  const sides = Object.fromEntries(Object.entries(looks).map(([k, [bg]]) => [k, std(bg, 0.8, 0, { emissive: bg, emissiveIntensity: k === 'missed' ? 0.3 : 0 })]));
  const meshes = new Map();
  const label = (id, result) => {
    const t = document.createElement('canvas'); t.width = t.height = 128; const g = t.getContext('2d'), [bg, fg] = looks[result];
    g.fillStyle = bg; g.fillRect(0, 0, 128, 128); g.fillStyle = fg; g.font = `700 ${id > 99 ? 66 : 92}px "Barlow Semi Condensed"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(id), 64, 69);
    const tex = new THREE.CanvasTexture(t); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
  };
  const dress = (m, b) => {
    if (m.userData.result === b.result) return;
    if (m.userData.result) { m.material[2].map.dispose(); m.material[2].dispose(); }
    const s = sides[b.result]; m.material = [s, s, label(b.id, b.result), s, s, s]; m.userData.result = b.result;
  };
  const slots = { chute: 0, off_end: 0 };
  const SLOT_N = { chute: 4, off_end: 2 };
  const slotPos = (lane, k) => lane === 'chute'
    ? [BIN.x0 + 48 + (k % 2) * 66, 6 + BOX_Y / 2, BIN.z0 + 30 + (k >> 1) * 42]
    : [END.x0 + 34 + (k % 2) * 52, 6 + BOX_Y / 2, 0];
  let busy = 0;
  const drop = id => { const m = meshes.get(id); if (!m) return; belongs.remove(m); m.material[2].map.dispose(); m.material[2].dispose(); meshes.delete(id); };
  const belongs = new THREE.Group(); scene.add(belongs);

  function placeBoxes(now) {
    const seen = new Set();
    for (const b of line.boxes) {
      seen.add(b.id);
      let m = meshes.get(b.id);
      if (!m) { m = new THREE.Mesh(geo, null); m.castShadow = m.receiveShadow = true; belongs.add(m); meshes.set(b.id, m); }
      if (m.userData.gone) continue;
      dress(m, b);
      m.rotation.set(0, 0, 0);
      if (b.lane === 'belt') { m.position.set(b.pos - c.box_len_mm / 2, BELT_TOP + BOX_Y / 2, 0); m.userData.slot = null; continue; }
      if (m.userData.slot == null) {
        const k = slots[b.lane]; slots[b.lane] = (k + 1) % SLOT_N[b.lane];
        for (const o of meshes.values()) if (o !== m && o.userData.slot === k && o.userData.lane === b.lane) { o.userData.under = m; }
        Object.assign(m.userData, { slot: k, lane: b.lane, t0: now });
      }
      const dt = isStill ? 1e6 : now - m.userData.t0, [sx, sy, sz] = slotPos(b.lane, m.userData.slot);
      const x0 = b.pos - c.box_len_mm / 2;
      if (b.lane === 'chute') {
        // Pushed across the belt, down the slope, into the bin
        const a = clamp(dt / 260, 0, 1), s = clamp((dt - 260) / 420, 0, 1), f = clamp((dt - 680) / 170, 0, 1);
        const x = x0 + (sx - x0) * clamp(dt / 680, 0, 1);
        if (f > 0) m.position.set(sx, CB + 18 + (sy - CB - 18) * f * f, EDGE + (sz - EDGE) * f);
        else if (s > 0) { const z = IN + 10 + (EDGE - IN - 10) * s * s; m.position.set(x, CT - Math.tan(slope) * (z - IN) + BOX_Y / 2 + 4, z); m.rotation.x = slope; }
        else m.position.set(x, BELT_TOP + BOX_Y / 2, (IN + 10) * a);
        if (dt < 900) busy = now + 60; else for (const o of meshes.values()) if (o.userData.under === m) { o.userData.gone = true; o.visible = false; }
      } else {
        const f = clamp(dt / 300, 0, 1);
        m.position.set(x0 + (sx - x0) * f, BELT_TOP + BOX_Y / 2 + (sy - BELT_TOP - BOX_Y / 2) * f * f, sz);
        m.rotation.z = -0.5 * Math.sin(Math.PI * f);
        if (dt < 360) busy = now + 60; else for (const o of meshes.values()) if (o.userData.under === m) { o.userData.gone = true; o.visible = false; }
      }
    }
    for (const id of [...meshes.keys()]) if (!seen.has(id)) drop(id);
  }

  // Camera: fitted so the whole machine fills the space between the text and the controls, at any window size
  const camera = new THREE.PerspectiveCamera(13, 1, 50, 20000);
  const hull = [];
  for (const x of [X0 - 16, END.x1 + 4]) for (const z of [-SIDE - 20, SIDE]) for (const y of [0, BELT_TOP + 30]) hull.push(new THREE.Vector3(x, y, z));
  for (const x of [BIN.x0, BIN.x1]) hull.push(new THREE.Vector3(x, 0, BIN.z1 + 6));
  hull.push(new THREE.Vector3(LX, LY + 44, MZ));
  let size = { w: 1, h: 1 }, inset = { top: 0, right: 0, bottom: 0, left: 0 }, turn = 0;
  const tmp = new THREE.Vector3();
  function aim() {
    const { w, h } = size;
    const narrow = w < 720;
    const az = THREE.MathUtils.degToRad((narrow ? -22 : -11) + turn), el = THREE.MathUtils.degToRad(narrow ? 32 : 22);
    camera.aspect = w / h; camera.clearViewOffset();
    const target = new THREE.Vector3(MID + 40, 60, 40), dir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    const bounds = dist => {
      camera.position.copy(target).addScaledVector(dir, dist); camera.lookAt(target); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      const b = [1e9, 1e9, -1e9, -1e9];
      for (const p of hull) { tmp.copy(p).project(camera); const x = (tmp.x + 1) / 2 * w, y = (1 - tmp.y) / 2 * h; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
      return b;
    };
    const aw = w - inset.left - inset.right, ah = h - inset.top - inset.bottom;
    let lo = 600, hi = 14000;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2, b = bounds(m); if (b[2] - b[0] > aw || b[3] - b[1] > ah) lo = m; else hi = m; }
    const b = bounds(hi);
    camera.setViewOffset(w, h, (b[0] + b[2]) / 2 - (inset.left + aw / 2), (b[1] + b[3]) / 2 - (inset.top + ah / 2), w, h);
    camera.updateMatrixWorld();
    placeTags();
  }
  const anchors = {
    arrival: [new THREE.Vector3(0, BELT_TOP + 40, PZ), 1], gate: [new THREE.Vector3(PIVOT_X, BELT_TOP + 46, -(W / 2 - 6)), 1], lamp: [new THREE.Vector3(LX, LY + 43, MZ), 1],
    chute: [new THREE.Vector3(BIN.x1 + 4, 24, BIN.z1), 0], end: [new THREE.Vector3((END.x0 + END.x1) / 2, 0, END.z1 + 6), -1],
  };
  function placeTags() {
    for (const el of tags) {
      const [p, side] = anchors[el.dataset.anchor];
      tmp.copy(p).project(camera);
      el.style.transform = `translate(${((tmp.x + 1) / 2 * size.w).toFixed(1)}px, ${((1 - tmp.y) / 2 * size.h).toFixed(1)}px)`;
      el.dataset.side = side === 1 ? 'up' : side === 0 ? 'right' : 'down';
    }
  }
  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    size = { w: r.width, h: r.height };
    const cs = getComputedStyle(canvas);
    inset = Object.fromEntries(['top', 'right', 'bottom', 'left'].map(k => [k, parseFloat(cs.getPropertyValue(`--fit-${k}`)) || 0]));
    renderer.setPixelRatio(dpr); renderer.setSize(size.w, size.h, false);
    aim(); dirty = true;
  }

  // Drag sideways to look around the machine. Vertical swipes still scroll the page.
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, turn }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; turn = clamp(drag.turn - (e.clientX - drag.x) * 0.12, -24, 46); aim(); dirty = true; });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { drag = null; });

  let dirty = true, isStill = still, born = null, angle = 0, lastPhase = '';

  return {
    resize,
    get assembled() { return born !== null && (isStill || performance.now() - born >= ASSEMBLY_MS); },
    skipBuild() { if (born === null) born = -1e9; },
    setStill(v) { isStill = v; dirty = true; },
    invalidate() { dirty = true; },
    // Lower the canvas resolution if this machine can't keep up
    easeOff() { if (dpr > 1) { dpr = Math.max(1, dpr - 0.5); resize(); } },
    draw(now, dt) {
      if (born === null) born = now;
      const age = isStill ? 1e6 : now - born, building = age < ASSEMBLY_MS + 60;
      if (building) {
        for (const g of groups) {
          const k = clamp((age - g.userData.at) / PART_MS, 0, 1);
          g.visible = age > g.userData.at; g.position.copy(g.userData.from).multiplyScalar(1 - ease(k));
        }
        belongs.visible = age > ASSEMBLY_MS - 120;
      } else if (!belongs.visible || groups[0].position.y || groups.some(g => !g.visible || g.position.lengthSq())) { for (const g of groups) { g.visible = true; g.position.set(0, 0, 0); } belongs.visible = true; }
      const want = line.gate ? OUT : 0, swinging = Math.abs(want - angle) > 1e-3;
      if (!(building || dirty || line.moving || swinging || now < busy || lastPhase !== line.phase)) return false;
      const safe = line.phase === 'safe';
      top.material.map = safe ? texSafe : texRun;
      texRun.offset.x = texSafe.offset.x = -((line.pos / PITCH) % 1);
      for (const d of drums) d.rotation.z = -line.pos / 14;
      angle = isStill ? want : want > angle ? Math.min(want, angle + OUT * dt / 90) : Math.max(want, angle - OUT * dt / 90);
      paddle.rotation.y = -angle;
      for (const m of lamp) m.material = line.motor && !building ? M.lampOn : M.lampOff;
      for (const [x, set] of rays) set(line.beam(x));
      placeBoxes(now);
      lastPhase = line.phase; dirty = false;
      renderer.render(scene, camera);
      return true;
    },
  };
}
