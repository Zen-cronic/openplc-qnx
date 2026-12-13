// The conveyor on the first screen, in three.js. Every moving part is set from the line (js/line.js): belt marks from
// the belt travel, boxes from their position, the paddle from the gate output, the light from the motor output. When the
// outputs go off, the next frame shows everything stopped. Only two moves have their own clock: the parts coming
// together when the page opens, and a box sliding down the chute after it has left the belt.
import * as THREE from '../vendor/three/three.module.js';

const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const ease = k => 1 - (1 - k) ** 3;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Millimetres. x runs along the belt, y is up, z points to the near side.
const W = 100, TOP = 110, R = 15, PIVOT = { x: 258, z: -(W / 2 - 7) }, PADDLE = 120, OUT = THREE.MathUtils.degToRad(48), MARK = 50;
const ASSEMBLY_MS = 1500, PART_MS = 620;

// A box with rounded edges, so edges catch the light
function rb(x, y, z, r = 2) {
  r = Math.min(r, x / 2.01, y / 2.01, z / 2.01);
  const n = 5, g = new THREE.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed(), p = g.attributes.position, m = g.attributes.normal, v = new THREE.Vector3(), q = new THREE.Vector3(), h = 0.5 / n;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); q.set(v.x - Math.sign(v.x) * h, v.y - Math.sign(v.y) * h, v.z - Math.sign(v.z) * h).normalize();
    p.setXYZ(i, (x / 2 - r) * Math.sign(v.x) + q.x * r, (y / 2 - r) * Math.sign(v.y) + q.y * r, (z / 2 - r) * Math.sign(v.z) + q.z * r); m.setXYZ(i, q.x, q.y, q.z);
  }
  g.clearGroups();
  return g;
}
const cyl = (r, h, n = 32) => new THREE.CylinderGeometry(r, r, h, n);
// A cylinder with a rounded shoulder
const turned = (r, h, b = 3) => new THREE.LatheGeometry([[0, -h / 2], [r - b, -h / 2], ...[1, 2, 3].map(i => [r - b + b * Math.sin(i * Math.PI / 6), -h / 2 + b - b * Math.cos(i * Math.PI / 6)]), ...[3, 2, 1].map(i => [r - b + b * Math.sin(i * Math.PI / 6), h / 2 - b + b * Math.cos(i * Math.PI / 6)]), [r - b, h / 2], [0, h / 2]].map(p => new THREE.Vector2(...p)), 40);
// Many small parts of one material become one mesh
function merge(list) {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal']) { const a = new Float32Array(list.reduce((t, x) => t + x.attributes[k].array.length, 0)); let o = 0; for (const x of list) { a.set(x.attributes[k].array, o); o += x.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
  return g;
}

export function createScene(canvas, tags, line, { still }) {
  const T = { panel: css('--panel'), band: css('--band'), ink: css('--ink'), rule: css('--rule'), box: css('--box'), warn: css('--warn-fill'), alarm: css('--alarm-fill'), info: css('--info-fill'), lamp: css('--lamp-on'), lampOff: css('--lamp-off'), belt: css('--belt-dark'), mark: css('--belt-dark-line') };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  let dpr = Math.min(2, window.devicePixelRatio || 1);

  const { config: c } = line.rec;
  const X0 = -c.infeed_mm, X1 = c.belt_len_mm, LEN = X1 - X0, MID = (X0 + X1) / 2, G = c.sensor_to_gate_mm;
  const scene = new THREE.Scene();
  const std = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const M = {
    shell: std(T.panel, 0.55), slot: std(T.rule, 0.7), leg: std('#B4BAB7', 0.5), foot: std(T.band, 0.7), steel: std('#C2C7C5', 0.35, 0.2), drive: std('#7D8685', 0.5), dark: std(T.band, 0.55),
    sheet: std('#C9CECB', 0.6), bolt: std('#8C9492', 0.4, 0.2), lensOff: std(T.lampOff, 0.25), lensOn: std(T.lamp, 0.25, 0, { emissive: T.lamp, emissiveIntensity: 0.25 }),
    beam: new THREE.MeshBasicMaterial({ color: T.box, transparent: true, opacity: 0.8 }),
  };

  // Light: a soft fill and one shadow-casting lamp from the upper left
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#8E9592', 2.1));
  const key = new THREE.DirectionalLight('#FFFFFF', 1.7);
  key.position.set(MID - 400, 1100, 520); key.target.position.set(MID + 40, 40, 30);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.9; key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -560, right: 620, top: 460, bottom: -460, near: 200, far: 2200 });
  scene.add(key, key.target);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.ShadowMaterial({ color: T.ink, opacity: 0.16 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  // Parts come in as groups, each from the side it is mounted from. Within a group, parts merge by material.
  const groups = [];
  const part = (from, at) => { const g = new THREE.Group(); g.userData = { from: new THREE.Vector3(...from), at, bins: new Map() }; scene.add(g); groups.push(g); return g; };
  const put = (g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const q = (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    const b = g.userData.bins; if (!b.has(mat)) b.set(mat, []); b.get(mat).push(q);
  };
  const added = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const legs = part([0, -190, 0], 0), frame = part([-900, 0, 0], 120), belt = part([-900, 0, 0], 300), drive = part([620, 0, 0], 520);
  const gate = part([0, 150, 0], 720), beams = part([0, 150, 0], 840), chute = part([0, 0, 420], 600), tray = part([700, 0, 0], 740);

  // Frame: two slotted side rails on three pairs of legs, with guide strips that open at the chute
  const RZ = W / 2 + 10, RH = 36, RY = TOP - 4 - RH / 2, CH = { x0: 270, x1: 436 };
  for (const s of [-1, 1]) { put(frame, rb(LEN + 16, RH, 18, 3), M.shell, MID, RY, s * RZ); for (const dy of [-8, 8]) put(frame, rb(LEN + 4, 3.2, 1.2, 0.5), M.slot, MID, RY + dy, s * (RZ + 9)); }
  for (const x of [X0 + 46, MID - 18, X1 - 40]) {
    for (const s of [-1, 1]) {
      put(legs, rb(22, RY - 14, 18, 2.5), M.leg, x, (RY + 2) / 2 + 3, s * (RZ - 1)); put(legs, turned(13, 6, 2), M.foot, x, 3, s * (RZ - 1));
      put(frame, rb(40, 26, 3, 1.2), M.shell, x, RY, s * (RZ + 10.4));
      for (const dx of [-13, 13]) for (const dy of [-7, 7]) put(frame, cyl(2.7, 2.4, 14), M.bolt, x + dx, RY + dy, s * (RZ + 12.6), Math.PI / 2);
    }
    put(legs, rb(14, 14, 2 * RZ - 16, 2), M.leg, x, 30, 0);
  }
  put(frame, rb(LEN - 30, 17, 4, 1.5), M.leg, MID, TOP + 3, -(W / 2 + 3));
  put(frame, rb(CH.x0 - X0 - 15, 17, 4, 1.5), M.leg, (X0 + 15 + CH.x0) / 2, TOP + 3, W / 2 + 3);
  put(frame, rb(X1 - 15 - CH.x1, 17, 4, 1.5), M.leg, (CH.x1 + X1 - 15) / 2, TOP + 3, W / 2 + 3);

  // Belt: one loop over both end rollers. Its marks move only with the belt travel.
  const bc = document.createElement('canvas'); bc.width = 256; bc.height = 8;
  { const g = bc.getContext('2d'); g.fillStyle = T.belt; g.fillRect(0, 0, 256, 8); g.fillStyle = T.mark; g.fillRect(122, 0, 10, 8); }
  const tex = new THREE.CanvasTexture(bc); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 8;
  {
    const pts = []; let s = 0; const at = (x, y, nx, ny) => { if (pts.length) { const p = pts.at(-1); s += Math.hypot(x - p.x, y - p.y); } pts.push({ x, y, nx, ny, s }); };
    const cy = TOP - R; at(MID, cy - R, 0, -1); at(X0, cy - R, 0, -1);
    for (let i = 1; i < 16; i++) { const a = -Math.PI / 2 - i * Math.PI / 16; at(X0 + R * Math.cos(a), cy + R * Math.sin(a), Math.cos(a), Math.sin(a)); }
    at(X0, TOP, 0, 1); at(X1, TOP, 0, 1);
    for (let i = 1; i < 16; i++) { const a = Math.PI / 2 - i * Math.PI / 16; at(X1 + R * Math.cos(a), cy + R * Math.sin(a), Math.cos(a), Math.sin(a)); }
    at(X1, cy - R, 0, -1); at(MID, cy - R, 0, -1);
    const pos = [], nor = [], uv = [], idx = [];
    pts.forEach((p, i) => { for (const z of [-W / 2, W / 2]) { pos.push(p.x, p.y, z); nor.push(p.nx, p.ny, 0); uv.push(p.s / MARK, z / W + 0.5); } if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    added(g, std('#FFFFFF', 0.85, 0, { map: tex, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }), belt);
  }
  put(belt, rb(LEN - 2 * R, 2 * R - 2, W - 0.6, 1), M.leg, MID, TOP - R - 0.4, 0);
  for (const x of [X0, X1]) for (const s of [-1, 1]) { put(belt, rb(38, 38, 12, 3), M.shell, x, TOP - R, s * (RZ - 1)); put(belt, turned(10, 4, 1), M.bolt, x, TOP - R, s * (RZ + 6), Math.PI / 2); }

  // Drive at the belt end: gearbox, finned motor, and the motor light on top
  const DZ = -(RZ + 34), DX = X1 - 4, DY = TOP - R;
  put(drive, rb(52, 56, 46, 5), M.drive, DX, DY, DZ); put(drive, turned(25, 96, 4), M.drive, DX - 74, DY, DZ, 0, 0, Math.PI / 2);
  for (let i = 0; i < 13; i++) put(drive, turned(28.5, 2.6, 1), M.drive, DX - 40 - i * 5.6, DY, DZ, 0, 0, Math.PI / 2);
  put(drive, rb(40, 18, 36, 4), M.drive, DX, DY + 32, DZ); put(drive, turned(17, 8, 2), M.dark, DX, DY + 44, DZ);
  const lens = added(new THREE.LatheGeometry([[13, 0], [13, 13], [12.4, 17], [10.4, 20.5], [7, 23], [3, 24.2], [0, 24.4]].map(p => new THREE.Vector2(...p)), 40), M.lensOff, drive); lens.position.set(DX, DY + 48, DZ);

  // Gate: an actuator beside the far rail turns a paddle on an upright shaft
  put(gate, rb(46, 44, 30, 4), M.drive, PIVOT.x, TOP - 20, -(RZ + 26)); put(gate, cyl(5, 44, 24), M.steel, PIVOT.x, TOP + 22, PIVOT.z);
  const paddle = new THREE.Group(); paddle.position.set(PIVOT.x, TOP + 18, PIVOT.z); gate.add(paddle);
  added(turned(9, 30, 2), M.dark, paddle);
  added(rb(PADDLE - 6, 26, 7, 3), M.shell, paddle).position.set(PADDLE / 2 + 3, 0, 0); added(rb(PADDLE - 6, 7, 8, 2), M.dark, paddle).position.set(PADDLE / 2 + 3, -9, 0);

  // Chute, and the tray at the belt end, in folded sheet
  const CI = W / 2 + 4, CO = W / 2 + 128, CT = TOP - 5, CB = 50, SL = Math.atan2(CT - CB, CO - CI), SLEN = Math.hypot(CT - CB, CO - CI), CX = (CH.x0 + CH.x1) / 2, CW = CH.x1 - CH.x0;
  put(chute, rb(CW, 3, SLEN, 1), M.sheet, CX, (CT + CB) / 2, (CI + CO) / 2, SL);
  for (const x of [CH.x0, CH.x1]) put(chute, rb(3.4, 30, SLEN, 1.5), M.shell, x, (CT + CB) / 2 + 12, (CI + CO) / 2, SL);
  put(chute, rb(CW + 3.4, 34, 3.4, 1.5), M.shell, CX, CB + 10, CO + 2);
  for (const x of [CH.x0 + 12, CH.x1 - 12]) { put(chute, rb(14, CB - 8, 14, 2), M.leg, x, (CB - 8) / 2 + 3, CO - 14); put(chute, turned(10, 5, 1.5), M.foot, x, 2.5, CO - 14); }
  const TR = { x0: X1 + 30, x1: X1 + 146, z: 56, y: 40 }, TX = (TR.x0 + TR.x1) / 2;
  put(tray, rb(116, 3, 112, 1), M.sheet, TX, TR.y, 0);
  for (const z of [-TR.z, TR.z]) put(tray, rb(119, 26, 3.4, 1.5), M.shell, TX, TR.y + 11, z);
  put(tray, rb(3.4, 12, 112, 1.5), M.shell, TR.x0, TR.y + 4, 0); put(tray, rb(3.4, 26, 112, 1.5), M.shell, TR.x1, TR.y + 11, 0);
  for (const x of [TR.x0 + 12, TR.x1 - 12]) for (const z of [12 - TR.z, TR.z - 12]) { put(tray, rb(12, TR.y - 5, 12, 2), M.leg, x, (TR.y - 5) / 2 + 3, z); put(tray, turned(9, 5, 1.5), M.foot, x, 2.5, z); }

  // Place names are printed on the sheet metal
  const sign = (g, text, w, h, x, y, z) => {
    const k = 8, cv = document.createElement('canvas'); cv.width = w * k; cv.height = h * k; const d = cv.getContext('2d');
    d.fillStyle = T.ink; d.font = `700 ${h * k * 0.9}px "Barlow Semi Condensed"`; d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillText(text, cv.width / 2, cv.height * 0.52);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(x, y, z); g.add(m);
  };
  sign(chute, 'Diverted', 110, 25, CX, CB + 10, CO + 4); sign(tray, 'Belt end', 100, 21, TX, TR.y + 11, TR.z + 2);

  // Beams: a sensor on a bracket at the far side. The simulated beams are infrared, and are drawn so they can be seen.
  const beam = (x, from) => {
    const z = -(RZ + 12); put(beams, rb(10, 62, 6, 1.5), M.leg, x, TOP + 4, z); put(beams, rb(20, 26, 22, 3), M.dark, x, TOP + 23, z + 11); put(beams, turned(5.5, 2.4, 0.8), M.steel, x, TOP + 18, z + 22.5, Math.PI / 2);
    const m = new THREE.Mesh(cyl(1, 1, 10), M.beam); m.rotation.x = Math.PI / 2; beams.add(m);
    return (hit, stop = W / 2 + 2) => { const to = hit ? -19 : stop, r = hit ? 2.6 : 1.3; m.scale.set(r, Math.max(1, to - from), r); m.position.set(x, TOP + 18, (to + from) / 2); };
  };
  const arrival = beam(0, -(W / 2 + 4)), atGate = beam(G, -34);
  for (const g of groups) for (const [mat, list] of g.userData.bins) added(merge(list), mat, g);

  // Where the machine stands close to the floor: a soft dark patch, painted once
  const ground = new THREE.Group(); scene.add(ground);
  {
    const k = 0.5, w = 1200, h = 640, cv = document.createElement('canvas'); cv.width = w * k; cv.height = h * k; const d = cv.getContext('2d'), ox = MID + 40 - w / 2, oz = 40 - h / 2;
    const patch = (x0, z0, x1, z1, blur, a) => { d.shadowColor = `rgba(29,34,36,${a})`; d.shadowBlur = blur * k * 2; d.shadowOffsetX = 5000; d.fillStyle = '#000'; d.fillRect((x0 - ox) * k - 5000, (z0 - oz) * k, (x1 - x0) * k, (z1 - z0) * k); };
    patch(X0 + 10, -56, X1, 56, 34, 0.42); patch(CH.x0 + 8, 60, CH.x1 - 8, CO - 4, 26, 0.3); patch(TR.x0 + 4, -50, TR.x1 - 4, 50, 22, 0.34);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(MID + 40, 0.3, 40); ground.add(m);
  }
  // The outline painted on the floor: red while the controller is gone, blue while the line waits for Start
  const rr = (P, x0, z0, x1, z1, r) => { const s = new P(); s.moveTo(x0 + r, z0); s.lineTo(x1 - r, z0); s.absarc(x1 - r, z0 + r, r, -Math.PI / 2, 0); s.lineTo(x1, z1 - r); s.absarc(x1 - r, z1 - r, r, 0, Math.PI / 2); s.lineTo(x0 + r, z1); s.absarc(x0 + r, z1 - r, r, Math.PI / 2, Math.PI); s.lineTo(x0, z0 + r); s.absarc(x0 + r, z0 + r, r, Math.PI, Math.PI * 1.5); return s; };
  const A = { x0: X0 - 40, x1: TR.x1 + 34, z0: -124, z1: CO + 16 }, LW = 8, ring = rr(THREE.Shape, A.x0, A.z0, A.x1, A.z1, 34); ring.holes.push(rr(THREE.Path, A.x0 + LW, A.z0 + LW, A.x1 - LW, A.z1 - LW, 34 - LW));
  const outline = new THREE.Mesh(new THREE.ShapeGeometry(ring, 16), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); outline.rotation.x = Math.PI / 2; outline.position.y = 0.6; outline.visible = false; scene.add(outline);

  // Boxes: white on the belt, dark when diverted, yellow when missed, as on the operator screen
  const B = { x: c.box_len_mm, y: 30, z: 38 }, body = rb(B.x, B.y, B.z, 2.2), lid = new THREE.PlaneGeometry(B.x - 5, B.z - 5), side = new THREE.PlaneGeometry(B.x - 6, B.y - 5);
  const onBox = css('--on-box') || T.ink, looks = { pending: [T.box, onBox], passed: [T.box, onBox], diverted: ['#2C3337', T.box], missed: [T.warn, onBox] };
  const boxes = new THREE.Group(), pool = new Map(); scene.add(boxes);
  const face = (n, fg, w, h) => {
    const cv = document.createElement('canvas'); cv.width = w * 5; cv.height = h * 5; const g = cv.getContext('2d'); g.fillStyle = fg; g.font = `700 ${h * (n > 99 ? 3.4 : 5)}px "Barlow Semi Condensed"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), cv.width / 2, cv.height * 0.55);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshBasicMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
  };
  const strip = n => { for (const m of n.children) { m.material?.map?.dispose(); m.material?.dispose(); } };
  function boxFor(b) {
    let n = pool.get(b.id);
    if (!n) { n = new THREE.Group(); n.add(added(body, null, n), new THREE.Mesh(lid), new THREE.Mesh(side)); n.children[1].rotation.x = -Math.PI / 2; n.children[1].position.y = B.y / 2 + 0.2; n.children[2].position.z = B.z / 2 + 0.2; boxes.add(n); pool.set(b.id, n); }
    if (n.userData.look !== b.result) { if (n.userData.look) strip(n); n.userData.look = b.result; const [bg, fg] = looks[b.result]; n.children[0].material = std(bg, 0.65, 0, { transparent: true }); n.children[1].material = face(b.id, fg, B.x - 5, B.z - 5); n.children[2].material = face(b.id, fg, B.x - 6, B.y - 5); }
    return n;
  }
  const next = { chute: 0, off_end: 0 };
  const spot = (lane, k) => { if (lane === 'off_end') return [TR.x0 + 32 + k * 50, TR.y + 1.5 + B.y / 2, 0]; const a = 0.6 * SLEN; return [CH.x0 + 46 + k * 66, CT - Math.sin(SL) * a + B.y / 2 + 2, CI + Math.cos(SL) * a]; };
  let busy = 0, isStill = still;
  function placeBoxes(now) {
    const seen = new Set();
    for (const b of line.boxes) {
      seen.add(b.id); const n = boxFor(b), u = n.userData; n.rotation.set(0, 0, 0);
      if (b.lane === 'belt') { n.position.set(b.pos - B.x / 2, TOP + B.y / 2, 0); u.slot = null; n.visible = true; continue; }
      if (u.slot == null) {
        const k = next[b.lane]; next[b.lane] = 1 - k;
        for (const o of pool.values()) if (o !== n && o.userData.lane === b.lane && o.userData.slot === k) o.userData.leaves = now;   // the box that lay here is taken away
        Object.assign(u, { slot: k, lane: b.lane, t0: now });
      }
      if (u.leaves) { const a = isStill ? 0 : clamp(1 - (now - u.leaves) / 220, 0, 1); n.visible = a > 0; for (const m of n.children) m.material.opacity = a; if (a > 0) busy = now + 60; }
      const dt = isStill ? 1e6 : now - u.t0, [sx, sy, sz] = spot(b.lane, u.slot), x0 = b.pos - B.x / 2;
      if (b.lane === 'chute') {   // pushed across the belt, then down the slope to its place
        const a = clamp(dt / 260, 0, 1), s = clamp((dt - 260) / 420, 0, 1), x = x0 + (sx - x0) * clamp(dt / 680, 0, 1);
        if (s > 0) { const z = CI + 8 + (sz - CI - 8) * (1 - (1 - s) ** 2); n.position.set(x, CT - Math.tan(SL) * (z - CI) + B.y / 2 + 2, z); n.rotation.x = SL; } else n.position.set(x, TOP + B.y / 2, (CI + 8) * a);
        if (dt < 740) busy = now + 60;
      } else {
        const f = clamp(dt / 300, 0, 1); n.position.set(x0 + (sx - x0) * f, TOP + B.y / 2 + (sy - TOP - B.y / 2) * f * f, sz); n.rotation.z = -0.5 * Math.sin(Math.PI * f);
        if (dt < 360) busy = now + 60;
      }
    }
    for (const [id, n] of pool) if (!seen.has(id)) { strip(n); boxes.remove(n); pool.delete(id); }
  }

  // Camera: fitted so the whole machine fills the space between the text and the controls, at any window size
  const camera = new THREE.PerspectiveCamera(13, 1, 50, 20000);
  const hull = [];
  for (const x of [A.x0, A.x1]) for (const z of [A.z0, A.z1]) hull.push(new THREE.Vector3(x, 0, z));
  hull.push(new THREE.Vector3(DX, DY + 74, DZ), new THREE.Vector3(X0 - 16, TOP + 10, -RZ));
  let size = { w: 1, h: 1 }, inset = { top: 0, right: 0, bottom: 0, left: 0 }, turn = 0;
  const tmp = new THREE.Vector3();
  function aim() {
    const { w, h } = size;
    const narrow = w < 720;
    const az = THREE.MathUtils.degToRad((narrow ? -22 : -10) + turn), el = THREE.MathUtils.degToRad(narrow ? 34 : 23);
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
  const anchors = { arrival: new THREE.Vector3(0, TOP + 38, -(RZ + 2)), gate: new THREE.Vector3(PIVOT.x, TOP + 46, PIVOT.z), lamp: new THREE.Vector3(DX, DY + 74, DZ) };
  function placeTags() {
    for (const el of tags) {
      tmp.copy(anchors[el.dataset.anchor]).project(camera);
      el.style.transform = `translate(${((tmp.x + 1) / 2 * size.w).toFixed(1)}px, ${((1 - tmp.y) / 2 * size.h).toFixed(1)}px)`;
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

  let dirty = true, born = null, angle = 0, lastPhase = '';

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
        boxes.visible = age > ASSEMBLY_MS - 120;
      } else if (!boxes.visible || groups[0].position.y || groups.some(g => !g.visible || g.position.lengthSq())) { for (const g of groups) { g.visible = true; g.position.set(0, 0, 0); } boxes.visible = true; }
      const want = line.gate ? OUT : 0, swinging = Math.abs(want - angle) > 1e-3;
      if (!(building || dirty || line.moving || swinging || now < busy || lastPhase !== line.phase)) return false;
      tex.offset.x = -((line.pos / MARK) % 1);
      outline.visible = line.phase !== 'running'; outline.material.color.set(line.phase === 'safe' ? T.alarm : T.info);
      ground.visible = !building || age > 700;
      angle = isStill ? want : want > angle ? Math.min(want, angle + OUT * dt / 90) : Math.max(want, angle - OUT * dt / 90);
      paddle.rotation.y = -angle;
      lens.material = line.motor && !building ? M.lensOn : M.lensOff;
      arrival(line.beam(0)); atGate(line.beam(G), angle > 0.1 ? Math.min(W / 2 + 2, PIVOT.z + (G - PIVOT.x) * Math.tan(angle) - 5) : undefined);
      placeBoxes(now);
      lastPhase = line.phase; dirty = false;
      renderer.render(scene, camera);
      return true;
    },
  };
}
