// Floor view: the parts every machine is built from, modelled in code. Units are millimetres, y is up.
//
// Parts that never move collect by material and merge into one mesh per material, as on conveyor 1, so the frame stays
// cheap enough to light several times. A part that moves is its own group.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { textTexture } from './plant3d-machine.js';
import { makeMaterials, finishes } from './plant3d-palette.js';

export const QUARTER = Math.PI / 2;

// How wide a printed word is, in millimetres, for letters on a plate h high
let ruler;
const printWidth = (text, h) => { ruler ??= document.createElement('canvas').getContext('2d'); ruler.font = `600 ${h * 0.82}px "Barlow Semi Condensed"`; return ruler.measureText(text).width + h * 0.3; };

export const block = (x, y, z, r = 4, seg = 1) => new RoundedBoxGeometry(x, y, z, seg, Math.min(r, x / 2.01, y / 2.01, z / 2.01));
export const rod = (r, h, n = 24) => new THREE.CylinderGeometry(r, r, h, n);
export const hex = (r, h) => new THREE.CylinderGeometry(r * 0.94, r, h, 6).toNonIndexed();
export const lathe = (pts, n = 32) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
export const turned = (r, h, b = 3, n = 32) => {
  const arc = [0, 1, 2, 3].map(i => [r - b + b * Math.sin(i * Math.PI / 6), b - b * Math.cos(i * Math.PI / 6)]);
  return lathe([[0, -h / 2], ...arc.map(([x, y]) => [x, y - h / 2]), ...arc.reverse().map(([x, y]) => [x, h / 2 - y]), [0, h / 2]], n);
};
export const cable = (pts, r = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), 32, r, 8);

export function makeKit(std, T) {
  // Every finish comes from the shared palette (plant3d-palette.js), which says what real part each colour belongs to.
  // The short names here are the roles the floor's parts use.
  const P = makeMaterials(std), F = finishes();
  const M = {
    body: P.enclosure, cabinet: P.cabinet, frame: P.extrusion, slot: P.slot, dark: P.base, drive: P.motor, gearbox: P.gearbox,
    fanCover: P.fanCover, sheet: P.sheet, steel: P.roller, bolt: P.fastener, rubber: P.rubber, foot: P.foot, stainless: P.stainless,
    cameraLens: P.sensor, guard: P.guard, protector: P.protector, pallet: P.pallet, load: P.carton, window: P.rooflight, wall: P.wall,
    plinth: P.plinth, rackUpright: P.rackUpright, rackBeam: P.rackBeam, door: P.rollUpDoor, housing: P.signalHousing, column: P.column,
  };
  // A lit lens in one colour, and an unlit one that keeps a hint of it, so a dark lamp still says what colour it is
  const lens = new Map();
  M.lens = (color, on) => {
    const k = `${color}${on}`;
    if (!lens.has(k)) lens.set(k, on ? std(color, 0.25, 0, 0.5, { emissive: color, emissiveIntensity: 0.35 }) : std(new THREE.Color(color).lerp(new THREE.Color(T.lensOff), 0.9), 0.35, 0, 0.6));
    return lens.get(k);
  };

  let bins = new Map();
  const at = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const put = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const g = (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(at.compose(new THREE.Vector3(x, y, z), q.setFromEuler(new THREE.Euler(rx, ry, rz)), one));
    g.clearGroups(); if (g.attributes.uv) g.deleteAttribute('uv');
    if (!bins.has(mat)) bins.set(mat, []);
    bins.get(mat).push(g);
  };
  // A part the program moves or relights: freeze() leaves it, and everything under it, out of the merge
  const moves = o => { o.userData.moves = true; return o; };
  const mesh = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const mergeInto = parent => { for (const [mat, list] of bins) mesh(mergeGeometries(list), mat, parent); bins = new Map(); };
  // Collect the parts draw() puts, merged into their own group at (x, y, z)
  const group = (parent, x, y, z, draw, ry = 0) => {
    const g = new THREE.Group(), outer = bins; g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); bins = new Map(); draw(); mergeInto(g); bins = outer; return g;
  };
  const boltY = (x, y, z, r = 6) => { put(rod(r * 1.5, 2, 16), M.steel, x, y + 1, z); put(hex(r, 5), M.bolt, x, y + 4, z); };
  const boltZ = (x, y, z, s = 1, r = 6) => { put(rod(r * 1.5, 2, 16), M.steel, x, y, z + s, QUARTER); put(hex(r, 5), M.bolt, x, y, z + s * 4, s * QUARTER); };
  const foot = (x, z, h = 60) => { put(rod(9, h, 16), M.steel, x, h / 2, z); put(hex(15, 8), M.bolt, x, h - 10, z); put(lathe([[0, 0], [34, 0], [34, 6], [28, 10], [14, 15], [0, 15]], 24), M.foot, x, 0, z); };

  // Printed words on a face, in the label face. Faces +z unless turned.
  const print = (parent, text, w, h, x, y, z, ry = 0, ink = T.ink) => {
    // A word longer than its plate gets a wider plate, at the same letter height
    if (globalThis.HMI_I18N.on) w = Math.max(w, printWidth(text, h));
    const map = textTexture(Math.round(w * 1.2), Math.round(h * 1.2), (g, cw, ch) => { g.fillStyle = ink; g.font = `600 ${ch * 0.82}px "Barlow Semi Condensed"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cw / 2, ch * 0.55); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; parent.add(m); return m;
  };

  // A lamp that follows one signal: a lens on a dark base, facing +z unless turned. Returns set(on).
  const lamp = (parent, color, x, y, z, { r = 34, ry = 0, rx = 0 } = {}) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, 0); parent.add(g);
    const base = new THREE.Mesh(turned(r + 8, 18, 4), M.dark); base.rotation.x = QUARTER; base.position.z = 9; g.add(base);
    const l = new THREE.Mesh(lathe([[r, 0], [r, r * 0.3], [r * 0.85, r * 0.62], [r * 0.5, r * 0.85], [0, r * 0.92]], 32), M.lens(color, false));
    l.rotation.x = QUARTER; l.position.z = 18; g.add(l); moves(l);
    for (const o of [base, l]) o.castShadow = o.receiveShadow = true;
    let was = null;
    return on => { on = !!on; if (on === was) return false; was = on; l.material = M.lens(color, on); return true; };
  };

  // A push button on a panel facing +z: it sinks while the test holds it. Returns set(pressed).
  const button = (parent, color, x, y, z, { r = 26, mushroom = false } = {}) => {
    put(turned(r + 10, 14, 3), M.dark, x, y, z + 7, QUARTER);
    const b = moves(new THREE.Group()); b.position.set(x, y, z + 14); parent.add(b);
    const cap = new THREE.Mesh(mushroom ? lathe([[0, 0], [r * 0.6, 0], [r * 0.6, 14], [r * 1.5, 18], [r * 1.5, 26], [r * 1.2, 34], [0, 36]], 32) : turned(r, 18, 5), std(color, 0.4, 0));
    cap.rotation.x = QUARTER; if (!mushroom) cap.position.z = 9; cap.castShadow = cap.receiveShadow = true; b.add(cap);
    let was = null;
    return down => { down = !!down; if (down === was) return false; was = down; b.position.z = z + 14 - (down ? 8 : 0); return true; };
  };

  // A belt conveyor along x from 0 to len, belt surface at top, belt width w. Its marks move only with the belt.
  // Returns run(on, dt): the belt moves while its motor output is on.
  const BELT_MM_S = 300;
  const beltTexture = textTexture(256, 512, (g, w, h) => {
    g.fillStyle = F.belt.color; g.fillRect(0, 0, w, h);
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 5200; i++) { g.fillStyle = rnd() > 0.5 ? T.beltLight : T.beltDark; g.fillRect(rnd() * w, rnd() * h, 3, 3); }
    g.fillStyle = F.beltMark.color; g.fillRect(122, 0, 9, h);
  });
  const conveyor = (parent, len, { w = 460, top = 780, legs = null, guides = true, motorSide = -1, lampColor = T.lamp } = {}) => {
    const R = 50, RAIL = w / 2 + 30, AXLE = top - R, MARK = 300;
    for (const s of [-1, 1]) {
      put(block(len + 40, 130, 50, 8), M.body, len / 2, top - 70, s * RAIL);
      for (const dy of [-30, 30]) put(block(len + 20, 12, 4, 2), M.slot, len / 2, top - 70 + dy, s * (RAIL + 25));
      if (guides) put(block(len - 40, 50, 14, 5), M.frame, len / 2, top + 22, s * (w / 2 + 10));
    }
    const nLegs = Math.max(2, Math.round(len / 1300) + 1), at = legs || Array.from({ length: nLegs }, (_, i) => 120 + i * (len - 240) / (nLegs - 1));
    for (const x of at) {
      for (const s of [-1, 1]) { put(block(60, top - 200, 60, 6), M.frame, x, (top - 200) / 2 + 60, s * RAIL); foot(x, s * RAIL); }
      put(block(40, 40, 2 * RAIL, 5), M.frame, x, 160, 0);
    }
    for (const x of [0, len]) {
      put(rod(R - 4, w + 20, 32), M.steel, x, AXLE, 0, QUARTER);
      for (const s of [-1, 1]) { put(block(110, 100, 36, 8), M.body, x, AXLE, s * (RAIL - 2)); for (const dx of [-32, 32]) boltZ(x + dx, AXLE, s * (RAIL + 17), s, 5); }
    }
    const map = beltTexture.clone(); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.needsUpdate = true;
    const pts = [], cy = AXLE; let s = 0;
    const add = (x, y, nx, ny) => { const p = pts.at(-1); if (p) s += Math.hypot(x - p.x, y - p.y); pts.push({ x, y, nx, ny, s }); };
    const bend = (cx, from) => { for (let i = 1; i < 12; i++) { const a = from - i * Math.PI / 12; add(cx + R * Math.cos(a), cy + R * Math.sin(a), Math.cos(a), Math.sin(a)); } };
    add(len / 2, cy - R, 0, -1); add(0, cy - R, 0, -1); bend(0, -QUARTER); add(0, top, 0, 1); add(len, top, 0, 1); bend(len, QUARTER); add(len, cy - R, 0, -1); add(len / 2, cy - R, 0, -1);
    const pos = [], nor = [], uv = [], idx = [];
    pts.forEach((p, i) => { for (const z of [-w / 2, w / 2]) { pos.push(p.x, p.y, z); nor.push(p.nx, p.ny, 0); uv.push(p.s / MARK, z / w + 0.5); } if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
    const g = new THREE.BufferGeometry();
    for (const [name, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    g.setIndex(idx);
    mesh(g, std(T.white, 0.78, 0, 0.22, { map, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }), parent);
    put(block(len - 2 * R, 2 * R - 4, w - 2, 3), M.frame, len / 2, top - R - 1, 0);
    // Gear motor at the discharge end, with its run lamp
    const DZ = motorSide * (RAIL + 120), DX = len - 20;
    put(block(150, 160, 130, 12, 3), M.gearbox, DX, AXLE, DZ);
    put(turned(70, 240, 10, 24), M.drive, DX - 200, AXLE, DZ, 0, 0, QUARTER);
    for (let i = 0; i < 9; i++) put(turned(78, 6, 2, 20), M.drive, DX - 110 - i * 16, AXLE, DZ, 0, 0, QUARTER);
    put(turned(80, 70, 12), M.fanCover, DX - 350, AXLE, DZ, 0, 0, QUARTER);
    put(block(100, 50, 90, 8), M.drive, DX - 200, AXLE + 95, DZ);
    put(cable([[DX - 200, AXLE + 120, DZ], [DX - 260, AXLE + 150, DZ + motorSide * 30], [DX - 400, AXLE + 60, DZ + motorSide * 40], [DX - 420, 10, DZ + motorSide * 50]], 9), M.rubber);
    put(rod(16, 50, 20), M.steel, DX, AXLE + 105, DZ);
    const run = lamp(parent, lampColor, DX, AXLE + 130, DZ, { rx: -QUARTER, r: 30 });
    let at_mm = 0;
    return {
      run(on, dt) { if (on) { at_mm += BELT_MM_S * dt / 1000; map.offset.x = -((at_mm / MARK) % 1); } return run(on) || !!on; },
      top, rail: RAIL, motor: new THREE.Vector3(DX, AXLE + 180, DZ),
    };
  };

  // A through-beam photo-eye across a belt at x: emitter far side, receiver near side with its indicator light.
  const photoEye = (parent, x, y, halfW) => {
    for (const s of [-1, 1]) { put(block(24, 220, 14, 3), M.frame, x, y - 60, s * (halfW + 14)); put(block(44, 60, 40, 6, 3), M.dark, x, y + 20, s * halfW); }
    const beam = new THREE.Mesh(rod(3, 2 * halfW - 40, 8).rotateX(QUARTER), new THREE.MeshBasicMaterial({ color: T.beam, transparent: true, opacity: 0.7 }));
    beam.position.set(x, y + 20, 0); parent.add(beam);
    return lamp(parent, T.warn, x, y + 62, halfW + 8, { r: 10 });
  };

  // A pneumatic pusher on the far side at x that pushes toward +z by `stroke`. Returns set(out, dt): eased in 150 ms.
  const pusher = (parent, x, y, z, stroke, { plate = 260 } = {}) => {
    put(block(120, 110, 420, 10), M.body, x, y, z - 210); put(rod(14, 440, 16), M.steel, x - 40, y + 40, z - 200, QUARTER); put(rod(14, 440, 16), M.steel, x + 40, y + 40, z - 200, QUARTER);
    put(turned(46, 360, 8), M.frame, x, y, z - 230, QUARTER);
    for (const s of [-1, 1]) { put(block(60, y - 40, 60, 6), M.frame, x + s * 120, (y - 40) / 2 + 60, z - 300); foot(x + s * 120, z - 300); }
    put(block(300, 40, 60, 6), M.frame, x, y - 60, z - 300);
    const head = moves(group(parent, x, y, z, () => { put(rod(14, 220, 16), M.steel, 0, 0, -110, QUARTER); put(block(plate, 150, 22, 6), M.dark, 0, 0, 0); put(block(plate - 30, 120, 8, 3), M.rubber, 0, 0, 14); }));
    let k = 0, want = 0;
    return (out, dt) => { want = out ? 1 : 0; if (k === want) return false; k = want > k ? Math.min(1, k + dt / 150) : Math.max(0, k - dt / 150); head.position.z = z + k * stroke; return true; };
  };

  // A control station on a post, panel facing +z at the given height
  // Positions are in the parent's frame, like put(). at(dx, dy) is a point on the panel's face.
  const station = (x, z, { h = 1150, w = 300 } = {}) => {
    put(block(70, h - 120, 70, 6), M.frame, x, (h - 120) / 2, z - 40); put(block(200, 20, 200, 6), M.dark, x, 10, z - 40);
    put(block(w, 260, 120, 12, 3), M.cabinet, x, h, z);
    return { at: (dx, dy) => [x + dx, h + dy, z + 60] };
  };

  return { M, put, mesh, mergeInto, group, moves, boltY, boltZ, foot, print, lamp, button, conveyor, photoEye, pusher, station, begin: () => { bins = new Map(); }, flush: parent => mergeInto(parent) };
}
