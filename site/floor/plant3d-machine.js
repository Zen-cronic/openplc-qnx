// 3D plant view: the conveyor, modelled in code.
//
// Units are millimetres. x runs along the belt from the arrival beam (0), y is up, z points to the near side. Belt
// length, beam and gate positions and the box length come from the line's configuration. The rest of the machine is a
// drawing around them. Returns the parts that the state moves.
import './i18n.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeMaterials, finishes } from './plant3d-palette.js';

export const TOP = 110;        // belt surface above the floor
export const BELT_W = 100;
const ROLLER_R = 15, MARK = 50;
const RAIL_Z = BELT_W / 2 + 10, RAIL_H = 36, RAIL_Y = TOP - 4 - RAIL_H / 2, FACE = RAIL_Z + 9;
const QUARTER = Math.PI / 2;

// Shapes
const block = (x, y, z, r = 2, seg = 2) => new RoundedBoxGeometry(x, y, z, seg, Math.min(r, x / 2.01, y / 2.01, z / 2.01));
const rod = (r, h, n = 28) => new THREE.CylinderGeometry(r, r, h, n);
const hex = (r, h) => new THREE.CylinderGeometry(r * 0.94, r, h, 6).toNonIndexed();
const lathe = (pts, n = 40) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
// A round part with rounded shoulders
const turned = (r, h, b = 3, n = 40) => {
  const arc = [0, 1, 2, 3].map(i => [r - b + b * Math.sin(i * Math.PI / 6), b - b * Math.cos(i * Math.PI / 6)]);
  return lathe([[0, -h / 2], ...arc.map(([x, y]) => [x, y - h / 2]), ...arc.reverse().map(([x, y]) => [x, h / 2 - y]), [0, h / 2]], n);
};
const cable = (pts, r = 2.4) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), 40, r, 10);

export function textTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}

export function buildMachine(scene, cfg, T, std) {
  const X0 = -cfg.infeed_mm, X1 = cfg.belt_len_mm, LEN = X1 - X0, MID = (X0 + X1) / 2, GATE = cfg.sensor_to_gate_mm;
  // Real machine finishes (plant3d-palette.js). The lit motor light is a status colour, from the operator screen.
  const F = finishes(), M = { ...makeMaterials(std), lensOn: std(T.lamp, 0.25, 0, 0.5, { emissive: T.lamp, emissiveIntensity: 0.12 }) };

  // Parts that never move collect by material and merge into one mesh each, so a frame is cheap enough to light many times
  let bins = new Map(); const at = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const put = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const g = (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(at.compose(new THREE.Vector3(x, y, z), q.setFromEuler(new THREE.Euler(rx, ry, rz)), one));
    g.clearGroups(); g.deleteAttribute('uv');
    if (!bins.has(mat)) bins.set(mat, []);
    bins.get(mat).push(g);
  };
  const mesh = (geo, mat, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const mergeInto = parent => { for (const [mat, list] of bins) mesh(mergeGeometries(list), mat, parent); bins = new Map(); };
  // A part that moves as one piece. draw() uses put() with positions measured from the group's own origin.
  const moving = (x, y, z, draw) => { const group = new THREE.Group(), frame = bins; group.position.set(x, y, z); scene.add(group); bins = new Map(); draw(); mergeInto(group); bins = frame; return group; };
  // A hex bolt on a washer, on a face that looks along z (s = 1 near, -1 far) or up
  const boltZ = (x, y, z, s = 1, r = 3.1) => { put(rod(r * 1.5, 1, 20), M.fastener, x, y, z + s * 0.5, QUARTER); put(hex(r, 2.8), M.fastener, x, y, z + s * 2.2, s * QUARTER); };
  const boltY = (x, y, z, r = 2.6) => { put(rod(r * 1.5, 0.8, 20), M.fastener, x, y + 0.4, z); put(hex(r, 2.4), M.fastener, x, y + 1.8, z); };
  const print = (text, w, h, x, y, z) => {
    const map = textTexture(w * 8, h * 8, (g, cw, ch) => { g.fillStyle = T.label ?? T.ink; g.font = `600 ${ch * 0.86}px "Barlow Semi Condensed"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cw / 2, ch * 0.54); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(x, y, z); m.receiveShadow = true; scene.add(m);
  };

  // Frame: two slotted aluminium rails on three pairs of legs with levelling feet
  const CHUTE = { x0: GATE - 30, x1: GATE + 136 };
  const LEGS = [X0 + 46, MID - 18, X1 - 40], NAME_X = (LEGS[0] + LEGS[1]) / 2 + 6;
  for (const s of [-1, 1]) {
    put(block(LEN + 16, RAIL_H, 18, 3), M.extrusion, MID, RAIL_Y, s * RAIL_Z);
    for (const dy of [-9, 9]) { put(block(LEN + 4, 4.4, 1.2, 0.5), M.slot, MID, RAIL_Y + dy, s * FACE); put(block(LEN + 4, 1.4, 1.6, 0.5), M.sensor, MID, RAIL_Y + dy, s * FACE); }
    // Ends of the rollers that carry the belt
    for (let i = 1; i < 7; i++) { const x = X0 + i * LEN / 7; if (LEGS.every(l => Math.abs(l - x) > 26) && Math.abs(x - NAME_X) > 60) boltZ(x, RAIL_Y, s * (FACE + 0.2), s, 2.6); }
  }
  for (const x of LEGS) {
    for (const s of [-1, 1]) {
      const z = s * (RAIL_Z - 1), h = RAIL_Y - 18;
      put(block(22, h, 20, 2.5), M.extrusion, x, 18 + h / 2, z);
      for (const dz of [-1, 1]) put(block(4, h - 6, 1, 0.4), M.slot, x, 18 + h / 2, z + dz * 10);
      put(block(1, h - 6, 4, 0.4), M.slot, x - 11, 18 + h / 2, z);
      put(block(26, 4, 24, 1.2), M.bracket, x, 17, z);
      put(rod(4, 14, 20), M.fastener, x, 10, z); put(hex(7, 3.6), M.fastener, x, 12.4, z); put(lathe([[0, 0], [14, 0], [14, 2.4], [12, 4], [6, 6.4], [0, 6.4]]), M.foot, x, 0, z);
      put(block(42, 28, 3, 1.2), M.bracket, x, RAIL_Y, s * (FACE + 1.6));
      for (const dx of [-14, 14]) for (const dy of [-8, 8]) boltZ(x + dx, RAIL_Y + dy, s * (FACE + 3), s);
    }
    put(block(14, 14, 2 * RAIL_Z - 18, 2), M.extrusion, x, 34, 0);
  }
  put(block(LEGS[2] - LEGS[0] - 20, 14, 12, 2), M.extrusion, (LEGS[0] + LEGS[2]) / 2, 34, -(RAIL_Z - 1));

  // Side guides on clamp brackets, open on the near side at the chute
  const guide = (x0, x1, s) => {
    put(block(x1 - x0, 15, 4, 1.5), M.guide, (x0 + x1) / 2, TOP + 5, s * (BELT_W / 2 + 3));
    const n = Math.max(2, Math.round((x1 - x0) / 130));
    for (let i = 0; i < n; i++) {
      const x = x0 + 16 + i * (x1 - x0 - 32) / (n - 1);
      put(block(12, 4, 18, 1), M.bracket, x, TOP - 2, s * (RAIL_Z + 1)); put(block(12, 17, 4, 1), M.bracket, x, TOP + 5, s * (BELT_W / 2 + 7)); boltY(x, TOP, s * (RAIL_Z + 4), 2.2);
    }
  };
  guide(X0 + 22, X1 - 22, -1); guide(X0 + 22, CHUTE.x0 - 4, 1); guide(CHUTE.x1 + 4, X1 - 22, 1);

  // Belt: one loop over both end rollers. Its marks move only with the belt travel.
  const beltMap = textTexture(256, 512, (g, w, h) => {
    g.fillStyle = F.belt.color; g.fillRect(0, 0, w, h);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 5200; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.05)'; g.fillRect(rnd() * w, rnd() * h, 3, 3); }
    g.fillStyle = F.beltMark.color; g.fillRect(122, 0, 9, h);
  });
  beltMap.wrapS = beltMap.wrapT = THREE.RepeatWrapping;
  {
    const pts = [], cy = TOP - ROLLER_R; let s = 0;
    const add = (x, y, nx, ny) => { const p = pts.at(-1); if (p) s += Math.hypot(x - p.x, y - p.y); pts.push({ x, y, nx, ny, s }); };
    const bend = (cx, from) => { for (let i = 1; i < 16; i++) { const a = from - i * Math.PI / 16; add(cx + ROLLER_R * Math.cos(a), cy + ROLLER_R * Math.sin(a), Math.cos(a), Math.sin(a)); } };
    add(MID, cy - ROLLER_R, 0, -1); add(X0, cy - ROLLER_R, 0, -1); bend(X0, -QUARTER); add(X0, TOP, 0, 1); add(X1, TOP, 0, 1); bend(X1, QUARTER); add(X1, cy - ROLLER_R, 0, -1); add(MID, cy - ROLLER_R, 0, -1);
    const pos = [], nor = [], uv = [], idx = [];
    pts.forEach((p, i) => { for (const z of [-BELT_W / 2, BELT_W / 2]) { pos.push(p.x, p.y, z); nor.push(p.nx, p.ny, 0); uv.push(p.s / MARK, z / BELT_W + 0.5); } if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
    const g = new THREE.BufferGeometry();
    for (const [name, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    g.setIndex(idx);
    mesh(g, std('#FFFFFF', F.belt.roughness, F.belt.metalness, F.belt.reflect, { map: beltMap, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }));
  }
  put(block(LEN - 2 * ROLLER_R, 2 * ROLLER_R - 2, BELT_W - 0.6, 1), M.slider, MID, TOP - ROLLER_R - 0.4, 0);

  // End rollers in four-bolt bearings, with a screw at the infeed end that sets the belt tension
  const AXLE = TOP - ROLLER_R;
  for (const x of [X0, X1]) {
    put(rod(ROLLER_R - 1.5, BELT_W + 2, 40), M.roller, x, AXLE, 0, QUARTER);
    for (const s of [-1, 1]) {
      put(block(42, 40, 14, 3), M.guard, x, AXLE, s * (RAIL_Z - 1)); put(block(36, 34, 3, 1.5), M.bearing, x, AXLE, s * (FACE - 1)); put(turned(13, 7, 2), M.bearing, x, AXLE, s * (FACE + 2), QUARTER);
      for (const dx of [-13, 13]) for (const dy of [-12, 12]) boltZ(x + dx, AXLE + dy, s * (FACE + 0.6), s, 2.3);
    }
  }
  for (const s of [-1, 1]) { put(rod(2.6, 26, 16), M.fastener, X0 - 30, AXLE, s * (RAIL_Z - 1), 0, 0, QUARTER); put(hex(5, 4), M.fastener, X0 - 25, AXLE, s * (RAIL_Z - 1), 0, 0, QUARTER); put(hex(5, 4), M.fastener, X0 - 38, AXLE, s * (RAIL_Z - 1), 0, 0, QUARTER); }
  // The near end of the drive roller's shaft turns with the belt
  const shaft = moving(X1, AXLE, FACE + 9, () => { put(rod(6.5, 9, 28), M.roller, 0, 0, 0, QUARTER); put(block(2.6, 5, 1.4, 0.3), M.rubber, 0, 3.4, 4.6); });

  // Belt encoder on the infeed roller. Its cable runs in under the belt.
  const EZ = FACE + 8;
  put(turned(17, 4, 1), M.bracket, X0, AXLE, EZ, QUARTER); put(turned(15.5, 24, 3), M.sensor, X0, AXLE, EZ + 14, QUARTER); put(turned(9, 2, 0.8), M.fastener, X0, AXLE, EZ + 26.5, QUARTER);
  put(rod(4.2, 9, 16), M.fastener, X0, AXLE - 18, EZ + 15);
  put(cable([[X0, AXLE - 20, EZ + 15], [X0 + 1, AXLE - 36, EZ + 14], [X0 + 12, AXLE - 52, EZ - 4], [X0 + 30, AXLE - 50, 40], [X0 + 60, AXLE - 34, 20]]), M.cable);

  // Drive at the belt end, far side: gearbox, finned motor with a fan cover, and the motor light
  const DZ = -(RAIL_Z + 36), DX = X1 - 4, DY = AXLE;
  put(block(54, 58, 48, 5, 3), M.gearbox, DX, DY, DZ); put(block(40, 3, 36, 1.2), M.gearbox, DX, DY + 30, DZ);
  for (const dx of [-16, 16]) for (const dz of [-14, 14]) boltY(DX + dx, DY + 31, DZ + dz, 2.4);
  put(turned(29, 7, 2), M.motor, DX - 30, DY, DZ, 0, 0, QUARTER);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * QUARTER; put(hex(3, 3), M.fastener, DX - 34.5, DY + 24 * Math.sin(a), DZ + 24 * Math.cos(a), 0, 0, QUARTER); }
  put(turned(24, 92, 4), M.motor, DX - 78, DY, DZ, 0, 0, QUARTER);
  for (let i = 0; i < 11; i++) put(turned(28.5, 2.4, 1), M.motor, DX - 42 - i * 5.8, DY, DZ, 0, 0, QUARTER);
  const FAN = DX - 120;
  put(turned(29, 26, 5), M.fanCover, FAN, DY, DZ, 0, 0, QUARTER); put(rod(20, 1, 36), M.rubber, FAN - 13, DY, DZ, 0, 0, QUARTER);
  for (const r of [6, 11, 16, 20.5]) put(new THREE.TorusGeometry(r, 0.9, 8, 36), M.fanCover, FAN - 14, DY, DZ, 0, QUARTER);
  for (let i = 0; i < 4; i++) put(block(1.6, 41, 1.6, 0.5), M.fanCover, FAN - 14, DY, DZ, i * Math.PI / 4);
  put(block(38, 18, 32, 3), M.motor, DX - 78, DY + 34, DZ); put(block(40, 3, 34, 1), M.motor, DX - 78, DY + 44, DZ);
  for (const dx of [-16, 16]) for (const dz of [-13, 13]) boltY(DX - 78 + dx, DY + 45, DZ + dz, 1.8);
  put(rod(4.6, 9, 16), M.fastener, DX - 101, DY + 34, DZ, 0, 0, QUARTER);
  put(cable([[DX - 104, DY + 34, DZ], [DX - 124, DY + 36, DZ - 2], [DX - 146, DY + 24, DZ - 8], [DX - 154, DY - 10, DZ - 10], [DX - 154, 40, DZ - 6], [DX - 154, 3, DZ - 2]], 3), M.powerCable);
  const LAMP_Y = DY + 31.5;
  put(rod(6, 18, 24), M.bracket, DX, LAMP_Y + 9, DZ); put(turned(17, 9, 2), M.sensor, DX, LAMP_Y + 20, DZ);
  const lens = mesh(lathe([[13, 0], [13, 13], [12.4, 17], [10.4, 20.5], [7, 23], [3, 24.2], [0, 24.4]], 48), M.lensOff); lens.position.set(DX, LAMP_Y + 24, DZ);

  // Gate: a servo on a bracket over the far rail turns a two-bar paddle. The gate beam passes between the bars.
  const PIVOT = { x: GATE - 42, z: -(BELT_W / 2 - 7) }, ARM = TOP + 40;
  put(block(34, 74, 6, 1.5), M.bracket, PIVOT.x, TOP + 5, -(FACE + 3)); for (const dx of [-10, 10]) boltZ(PIVOT.x + dx, RAIL_Y + 6, -(FACE + 6), -1);
  put(block(34, 5, 52, 1.5), M.bracket, PIVOT.x, ARM, -(FACE - 20)); put(block(4, 22, 22, 1), M.bracket, PIVOT.x - 15, ARM - 12, -(FACE - 8)); put(block(4, 22, 22, 1), M.bracket, PIVOT.x + 15, ARM - 12, -(FACE - 8));
  put(block(44, 34, 25, 2.5, 3), M.enclosure, PIVOT.x - 6, ARM + 20, PIVOT.z); put(block(58, 3.6, 25, 1), M.bracket, PIVOT.x - 6, ARM + 12, PIVOT.z); put(block(40, 3, 21, 1), M.enclosure, PIVOT.x - 6, ARM + 38, PIVOT.z);
  for (const dx of [-31, 19]) for (const dz of [-7, 7]) boltY(PIVOT.x + dx, ARM + 13.6, PIVOT.z + dz, 1.8);
  for (const dx of [-21, 9]) for (const dz of [-7, 7]) boltY(PIVOT.x + dx, ARM + 39.4, PIVOT.z + dz, 1.4);
  put(cable([[PIVOT.x - 28, ARM + 22, PIVOT.z - 4], [PIVOT.x - 44, ARM + 22, PIVOT.z - 10], [PIVOT.x - 50, ARM + 4, -(FACE - 2)], [PIVOT.x - 42, TOP - 10, -(FACE + 6)], [PIVOT.x - 40, 50, -(FACE + 5)]], 2), M.cable);
  const paddle = moving(PIVOT.x, TOP, PIVOT.z, () => {
    const L = 120;
    for (const y of [9, 27]) { put(block(L - 4, 9, 6, 1.6), M.paddle, L / 2 + 2, y, 0); put(block(L - 10, 6, 3, 1), M.rubber, L / 2 + 4, y, 3.4); put(hex(2.6, 2.4), M.fastener, 13, y, 5.2, QUARTER); }
    put(block(6, 27, 7, 1.6), M.paddle, L, 18, 0); put(rod(4.5, 38, 24), M.roller, 0, 20, 0); put(turned(9, 30, 2), M.hub, 0, 18, 0);
  });

  // Beams: an emitter on a far-side bracket. The beam is drawn so it can be seen, up to z = end when something is in it.
  const BEAM_Y = TOP + 18, beamMat = new THREE.MeshBasicMaterial({ color: '#F4F6F5', transparent: true, opacity: 0.8 });
  const head = (x, s) => {
    put(block(10, 58, 5, 1.2), M.bracket, x, TOP + 2, s * (FACE + 2.5)); boltZ(x, RAIL_Y + 6, s * (FACE + 5), s, 2.4);
    put(block(18, 24, 16, 2.5, 3), M.sensor, x, BEAM_Y + 3, s * (FACE - 2)); put(turned(5.5, 2.4, 0.8), M.lensOff, x, BEAM_Y, s * (FACE - 10.6), QUARTER);
    put(rod(3, 6, 14), M.fastener, x, BEAM_Y + 18, s * (FACE - 1));
  };
  const beam = (x, near) => {
    head(x, -1); if (near) head(x, 1);
    put(cable([[x, BEAM_Y + 20, -(FACE - 1)], [x + 1, BEAM_Y + 29, -FACE], [x + 12, BEAM_Y + 30, -(FACE + 9)], [x + 16, TOP, -(FACE + 12)], [x + 16, 60, -(FACE + 10)]], 1.8), M.cable);
    const m = new THREE.Mesh(rod(1.3, 1, 10).rotateX(QUARTER), beamMat), from = -(FACE - 11), clear = near ? FACE - 11 : BELT_W / 2 + 4; scene.add(m);
    return end => { const to = end ?? clear; m.scale.z = to - from; m.position.set(x, BEAM_Y, (to + from) / 2); };
  };
  const arrivalBeam = beam(0, true), gateBeam = beam(GATE, false);

  // Chute for diverted boxes, and a tray at the belt end, in folded sheet
  const CI = BELT_W / 2 + 4, CO = BELT_W / 2 + 150, CT = TOP - 5, CB = 46, SLOPE = Math.atan2(CT - CB, CO - CI), RUN = Math.hypot(CT - CB, CO - CI), CX = (CHUTE.x0 + CHUTE.x1) / 2, CW = CHUTE.x1 - CHUTE.x0;
  put(block(CW, 3, RUN, 1), M.stainless, CX, (CT + CB) / 2, (CI + CO) / 2, SLOPE);
  for (const [x, s] of [[CHUTE.x0, -1], [CHUTE.x1, 1]]) {
    put(block(3.4, 30, RUN, 1.5), M.stainless, x, (CT + CB) / 2 + 12, (CI + CO) / 2, SLOPE); put(block(9, 3, RUN, 1.2), M.stainless, x + s * 3, (CT + CB) / 2 + 27, (CI + CO) / 2 + 5.6, SLOPE);
    put(block(12, 14, 4, 1), M.bracket, x + s * 7, RAIL_Y + 8, FACE + 2); boltZ(x + s * 7, RAIL_Y + 8, FACE + 4, 1, 2.4);
  }
  put(block(CW + 12, 36, 3.4, 1.5), M.stainless, CX, CB + 11, CO + 2); put(block(CW - 8, 12, 4, 1.8), M.rubber, CX, CB + 14, CO - 2);
  for (const x of [CHUTE.x0 + 12, CHUTE.x1 - 12]) { put(block(14, CB - 12, 14, 2), M.extrusion, x, (CB - 12) / 2 + 8, CO - 14); put(rod(3.2, 8, 16), M.fastener, x, 6, CO - 14); put(lathe([[0, 0], [11, 0], [11, 2], [9, 3.4], [4, 5], [0, 5]]), M.foot, x, 0, CO - 14); }
  put(block(CW - 36, 10, 10, 2), M.extrusion, CX, 24, CO - 14);
  print(globalThis.HMI_I18N.tr('Diverted boxes'), 140, 21, CX, CB + 10.5, CO + 4);
  const TRAY = { x0: X1 + 30, x1: X1 + 146, z: 56, y: 40 }, TX = (TRAY.x0 + TRAY.x1) / 2, TW = TRAY.x1 - TRAY.x0;
  put(block(TW, 3, 2 * TRAY.z, 1), M.stainless, TX, TRAY.y, 0);
  for (const z of [-TRAY.z, TRAY.z]) put(block(TW + 3, 26, 3.4, 1.5), M.stainless, TX, TRAY.y + 11, z);
  for (const [x, h, y] of [[TRAY.x0, 12, 4], [TRAY.x1, 26, 11]]) put(block(3.4, h, 2 * TRAY.z, 1.5), M.stainless, x, TRAY.y + y, 0);
  for (const x of [TRAY.x0 + 12, TRAY.x1 - 12]) for (const z of [12 - TRAY.z, TRAY.z - 12]) { put(block(12, TRAY.y - 10, 12, 2), M.extrusion, x, (TRAY.y - 10) / 2 + 7, z); put(rod(3, 8, 16), M.fastener, x, 5, z); put(lathe([[0, 0], [10, 0], [10, 2], [8, 3.2], [4, 4.6], [0, 4.6]]), M.foot, x, 0, z); }
  print(globalThis.HMI_I18N.tr('Belt end'), 90, 18, TX, TRAY.y + 10.5, TRAY.z + 2);

  // Name plate on the near rail
  put(block(106, 26, 2, 1), M.nameplate, NAME_X, RAIL_Y, FACE + 1.4); print(globalThis.HMI_I18N.tr('Conveyor 1'), 100, 21, NAME_X, RAIL_Y, FACE + 2.6);
  for (const dx of [-48, 48]) put(rod(1.6, 1, 12), M.fastener, NAME_X + dx, RAIL_Y, FACE + 2.6, QUARTER);

  mergeInto(scene);

  // Places where boxes come to rest, filled from the lowest one
  const chuteSpots = [0.78, 0.48].flatMap(k => [0, 1, 2].map(i => ({ x: CHUTE.x0 + 35 + i * 49, d: k * RUN })));
  const traySpots = [-24, 24].flatMap(z => [0, 1].map(i => ({ x: TRAY.x0 + 34 + i * 48, z })));
  return {
    // Boxes that hold everything above the floor: the conveyor with its drive, the chute and the tray
    bounds: [[[X0 - 46, 0, DZ - 32], [X1 + 26, LAMP_Y + 52, FACE + 40]], [[CHUTE.x0 - 10, 0, FACE], [CHUTE.x1 + 10, TOP + 40, CO + 8]], [[TRAY.x0, 0, -TRAY.z - 4], [TRAY.x1 + 4, TOP, TRAY.z + 4]]],
    floorArea: { x0: X0 - 62, x1: TRAY.x1 + 40, z0: -158, z1: CO + 13 },
    middle: new THREE.Vector3(MID + 40, 40, 30), paddle, shaft, pivot: PIVOT,
    anchors: { arrival: new THREE.Vector3(0, BEAM_Y + 20, -(FACE - 2)), gate: new THREE.Vector3(PIVOT.x - 6, ARM + 41, PIVOT.z), motor: new THREE.Vector3(DX, LAMP_Y + 49, DZ), miss: new THREE.Vector3() },
    setBelt(mm) { beltMap.offset.x = -((mm / MARK) % 1); shaft.rotation.z = -(mm / ROLLER_R) % (2 * Math.PI); },
    setMotor(on) { lens.material = on ? M.lensOn : M.lensOff; },
    arrivalBeam, gateBeam,
    chute: { spots: chuteSpots, edge: CI, slope: SLOPE, height: (d, half) => CT - Math.sin(SLOPE) * d + (half + 1.5) / Math.cos(SLOPE), z: d => CI + Math.cos(SLOPE) * d },
    tray: { spots: traySpots, y: TRAY.y + 1.5 },
  };
}
