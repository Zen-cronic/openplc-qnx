// 3D plant view: conveyor 1 and what the state documents move on it. Used by the 3D view and the floor view.
//
// Positions come from the feed (plant3d-feed.js) and never run past the newest document. Two moves are eased after the
// state has already changed: the paddle swinging to the commanded side, and a box sliding to rest once it has left the
// belt. With reduced motion both jump to their end.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildMachine, textTexture, TOP } from './plant3d-machine.js';

const GATE_OPEN = THREE.MathUtils.degToRad(48), SWING_MS = 90;   // drawn swing, when the line's own gate_swing_ms is shorter
const BOX_H = 30, BOX_W = 38;
const mix = (a, b, k) => a + (b - a) * k;
const clamp01 = k => Math.min(1, Math.max(0, k));

// parent: the scene or a group to put the line in. Every length inside is in the line's millimetres.
export function createLine(parent, cfg, T, std, { reduced }) {
  const scene = parent;
  const m = buildMachine(scene, cfg, T, std);

  // A miss, measured on the belt: a solid print where the box was when the gate opened, a dashed one at the gate
  const L = cfg.box_len_mm, miss = new THREE.Group(); miss.visible = false; scene.add(miss);
  const missParts = (() => {
    const mat = new THREE.MeshStandardMaterial({ color: T.warn, roughness: 0.6 }), flat = (x, z, cx = 0, cz = 0) => new THREE.BoxGeometry(x, 0.6, z).translate(cx, 0, cz), w = 4, dashes = [];
    for (const o of [-14.5, 0, 14.5]) { for (const z of [-BOX_W / 2, BOX_W / 2]) dashes.push(flat(8, w, o - L / 2, z)); for (const x of [-L, 0]) dashes.push(flat(w, 8, x, o)); }
    return [flat(L + w, BOX_W + w, -L / 2), mergeGeometries(dashes), flat(1, 3)].map(g => { const p = new THREE.Mesh(g, mat); p.receiveShadow = true; miss.add(p); return p; });
  })();
  function setMiss(firedAt) {
    miss.visible = firedAt != null; if (firedAt == null) return;
    const gate = cfg.sensor_to_gate_mm, y = TOP + 0.7, gap = gate - L - firedAt, [was, at, bar] = missParts;
    was.position.set(firedAt, y, 0); at.position.set(gate, y, 0); bar.visible = gap > 0; bar.scale.x = Math.max(0.1, gap); bar.position.set(firedAt + gap / 2, y, 0);
    m.anchors.miss.set(firedAt - 3, y, BOX_W / 2);
  }

  // Boxes, in the operator screen's colours: white on the belt, dark when diverted, yellow when missed
  const boxes = new Map(), bodyGeo = (() => { const s = new THREE.Shape(), a = L / 2 - 2, b = BOX_W / 2 - 2; s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); const g = new THREE.ExtrudeGeometry(s, { depth: BOX_H - 4, bevelSize: 2, bevelThickness: 2, bevelSegments: 4 }); return g.rotateX(-Math.PI / 2).translate(0, 2 - BOX_H / 2, 0); })();
  const topGeo = new THREE.PlaneGeometry(L - 5, BOX_W - 5);
  // Diverted boxes are dark in every palette, so their numbers are white to read on the dark top
  const LOOK = { missed: [T.warn, T.ink], diverted: ['#2C3337', '#FFFFFF'] };
  const number = (id, w, h, bg, fg) => textTexture(w * 8, h * 8, (g, cw, ch) => { g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.fillStyle = fg; g.font = `700 ${ch * (id > 99 ? 0.55 : 0.92)}px "Barlow Semi Condensed"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(id), cw / 2, ch * 0.55); });
  const unpaint = b => { for (const p of b.group.children) { p.material.map?.dispose(); p.material.dispose(); } };
  function paint(b, result) {
    const [bg, fg] = LOOK[result] || [T.box, T.ink];
    if (b.look === bg) return false;
    if (b.look) unpaint(b);
    b.look = bg; b.body.material = std(bg, 0.6, 0, 0.28);
    b.top.material = std('#FFFFFF', 0.6, 0, 0.28, { map: number(b.id, L - 5, BOX_W - 5, bg, fg) });
    return true;
  }
  function makeBox(id) {
    const group = new THREE.Group(), body = new THREE.Mesh(bodyGeo), top = new THREE.Mesh(topGeo);
    body.castShadow = body.receiveShadow = top.receiveShadow = true;
    top.rotation.x = -Math.PI / 2; top.position.y = BOX_H / 2 + 0.1;
    group.add(body, top); scene.add(group);
    const b = { id, group, body, top, lane: null, spot: null, age: Infinity, look: null }; boxes.set(id, b); return b;
  }
  const dropBox = b => { unpaint(b); scene.remove(b.group); boxes.delete(b.id); };
  // A box that left the belt takes the lowest free place. With none free, the oldest box there is taken away.
  function takeSpot(b, spots) {
    const there = [...boxes.values()].filter(o => o !== b && o.lane === b.lane && o.spot != null && !o.gone), used = new Set(there.map(o => o.spot));
    b.spot = spots.findIndex((_, i) => !used.has(i));
    if (b.spot < 0) { const old = there.reduce((x, y) => x.id < y.id ? x : y); old.gone = true; old.group.visible = false; b.spot = old.spot; }
  }
  // Off the belt: pushed out of the way by the paddle, along it to the chute, then down to its place. Or over the belt end.
  function chutePath(b, x0) {
    const s = m.chute.spots[b.spot], half = BOX_H / 2, z1 = m.chute.edge + BOX_W / 2, low = s.d, a = b.age;
    const push = clamp01(a / SWING_MS), along = clamp01((a - SWING_MS) / 130), down = clamp01((a - SWING_MS - 130) / 380), slide = 1 - (1 - down) ** 2;
    const x = mix(mix(x0 - 13 * push, x0 + 22, along), s.x, slide), z = mix(mix(13 * push, z1, along), m.chute.z(low), slide);
    const d = (z - m.chute.edge) / Math.cos(m.chute.slope), tip = clamp01((z - m.chute.edge + 6) / 26);
    b.group.position.set(x, mix(TOP + half, m.chute.height(d, half), tip), z); b.group.rotation.set(m.chute.slope * tip, 0, 0);
    return a < SWING_MS + 510;
  }
  function trayPath(b, x0) {
    const s = m.tray.spots[b.spot], k = clamp01(b.age / 320);
    b.group.position.set(mix(x0, s.x, k), mix(TOP + BOX_H / 2, m.tray.y + BOX_H / 2, k * k), mix(0, s.z, k)); b.group.rotation.set(0, 0, -0.5 * Math.sin(Math.PI * k));
    return b.age < 320;
  }
  function moveBoxes({ doc, to, f }, dt) {
    let moved = false; const seen = new Set();
    for (const d of doc.boxes) {
      seen.add(d.id);
      const isNew = !boxes.has(d.id), b = boxes.get(d.id) || makeBox(d.id), lane = d.lane || 'belt', x0 = d.pos_mm - L / 2;
      const onWay = lane === 'chute' && (b.lane !== lane ? !isNew && !reduced : b.age < SWING_MS + 130);   // the colour changes as the box leaves the belt
      moved = paint(b, onWay ? 'pending' : d.result) || isNew || moved;
      if (lane === 'belt') {
        const next = to.boxes.find(n => n.id === d.id), x = mix(d.pos_mm, next ? Math.max(d.pos_mm, next.pos_mm) : d.pos_mm, f) - L / 2;
        if (b.group.position.x !== x) moved = true;
        b.group.position.set(x, TOP + BOX_H / 2, 0); b.lane = lane; continue;
      }
      if (b.lane !== lane) { b.age = isNew || reduced ? Infinity : 0; b.lane = lane; takeSpot(b, lane === 'chute' ? m.chute.spots : m.tray.spots); moved = true; } else if (b.age < Infinity) b.age += dt;
      if (b.settled && !moved && b.age === Infinity) continue;
      const sliding = (lane === 'chute' ? chutePath : trayPath)(b, x0);
      if (sliding) moved = true; else if (b.age < Infinity) { b.age = Infinity; moved = true; }
      b.settled = !sliding;
    }
    for (const [id, b] of boxes) if (!seen.has(id)) { dropBox(b); moved = true; }
    return moved;
  }


  let shownBelt = null, angle = 0, key = '';
  return {
    m, boxes,
    clear() { for (const b of [...boxes.values()]) dropBox(b); shownBelt = null; key = ''; },
    // look: what the page worked out from the same document (the miss to mark). Returns whether anything moved.
    update(v, look, dt) {
      let moved = false;
      const { doc, to, f } = v, belt = mix(doc.belt.pos_mm, Math.max(doc.belt.pos_mm, to.belt.pos_mm), f), open = doc.gate.cmd === 'divert';
      if (belt !== shownBelt) { shownBelt = belt; m.setBelt(belt); moved = true; }
      const target = open ? GATE_OPEN : 0, step = reduced ? Infinity : GATE_OPEN * dt / Math.max(SWING_MS, cfg.gate_swing_ms || 0);
      if (angle !== target) { angle = target > angle ? Math.min(target, angle + step) : Math.max(target, angle - step); m.paddle.rotation.y = -angle; moved = true; }
      moved = moveBoxes(v, dt) || moved;
      const k = JSON.stringify([doc.belt.running, doc.sensors, look.miss]);
      if (k !== key) { key = k; moved = true; m.setMotor(doc.belt.running); m.arrivalBeam(doc.sensors.arrival ? -BOX_W / 2 : null); setMiss(look.miss); }
      if (moved) {
        // A box on its way to the chute is already off the belt in the state, and still in front of the beam in the picture
        let end = doc.sensors.gate ? -BOX_W / 2 : null;
        for (const b of boxes.values()) if (b.lane === 'chute' && b.age < Infinity && Math.abs(b.group.position.x - cfg.sensor_to_gate_mm) < L / 2 && b.group.position.z < BOX_W) end = b.group.position.z - BOX_W / 2;
        m.gateBeam(end);
      }
      return moved;
    },
  };
}
