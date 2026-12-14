// More scenery: warehouse racking, the cabinet row, the control desk, the pallet carrier, a forklift and the small
// things a real floor has (pallets, cones, a tool cart, a cable reel, a ladder). No PLC drives any of it.
import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { box, cyl, merged, ease } from './geo.js';
import { mats, C } from './mats.js';
import { world } from './world.js';
import { AGV_LOOP } from './layout.js';
import { noRay } from './parts.jsx';

const tmp = new THREE.Object3D();
const rand = (i, s = 1) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

// Pallet racking: blue uprights, yellow beams, pallets of cases on four levels, about four in five places full
const RUNS = [[-12, 19, -16.9], [-12, 19, -13.4], [-28.4, -21.2, -16.9]];
export function Racks() {
  const m = mats('racks');
  const { frames, beams, pallets, cases, count } = useMemo(() => {
    const up = [], bm = [], pl = [], cs = [];
    const LEVELS = [0, 1.45, 2.9, 4.35], BAY = 2.7, D = 1.1;
    for (const [x1, x2, z] of RUNS) {
      for (let x = x1; x <= x2 + 0.01; x += BAY) for (const dz of [-D / 2, D / 2]) up.push(box(0.09, 5.4, 0.09, x, 2.7, z + dz));
      for (let x = x1; x < x2 - 0.1; x += BAY) for (const y of LEVELS) {
        if (y > 0) for (const dz of [-D / 2, D / 2]) bm.push(box(BAY, 0.12, 0.06, x + BAY / 2, y, z + dz));
        for (const px of [0.7, 2.0]) {
          const i = up.length + bm.length + Math.round(px * 10) + Math.round(y * 7);
          if (rand(i + x * 3 + z) > 0.8) continue;
          pl.push([x + px, y + 0.07, z]);
          const rows = 1 + Math.floor(rand(i, 2) * 3);
          for (let r = 0; r < rows; r++) for (let c = 0; c < 4; c++) cs.push([x + px - 0.27 + (c % 2) * 0.54, y + 0.3 + r * 0.32, z - 0.24 + Math.floor(c / 2) * 0.48]);
        }
      }
    }
    return { frames: merged(up), beams: merged(bm), pallets: pl, cases: cs, count: cs.length };
  }, []);
  const pal = useRef(), cs = useRef();
  const palGeo = useMemo(() => box(1.2, 0.14, 1.0), []), caseGeo = useMemo(() => box(0.52, 0.3, 0.46), []);
  useMemo(() => 0, []);
  const ready = useRef(false);
  useFrame(() => {
    if (ready.current || !pal.current || !cs.current) return; ready.current = true;
    pallets.forEach((p, i) => { tmp.position.set(...p); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); pal.current.setMatrixAt(i, tmp.matrix); });
    cases.forEach((p, i) => { tmp.position.set(...p); tmp.updateMatrix(); cs.current.setMatrixAt(i, tmp.matrix); });
    pal.current.instanceMatrix.needsUpdate = cs.current.instanceMatrix.needsUpdate = true;
    pal.current.computeBoundingSphere(); cs.current.computeBoundingSphere();
  });
  return (
    <group>
      <mesh geometry={frames} material={m.wire} castShadow raycast={noRay} />
      <mesh geometry={beams} material={m.yellow} castShadow raycast={noRay} />
      <instancedMesh ref={pal} args={[palGeo, m.steel, pallets.length]} raycast={noRay} frustumCulled={false} />
      <instancedMesh ref={cs} args={[caseGeo, m.box, count]} castShadow receiveShadow raycast={noRay} frustumCulled={false} />
    </group>
  );
}

// Ten cabinets with stack lights. Most stay green. Three show yellow on their own slow cycles, never in step.
export function Cabinets({ position }) {
  const m = mats('cabinets');
  const N = 10, P = 1.1;
  const g = useMemo(() => {
    const bodies = [], doors = [], screens = [], poles = [];
    for (let i = 0; i < N; i++) {
      const x = -((N - 1) * P) / 2 + i * P;
      bodies.push(box(0.9, 2.0, 0.6, x, 1.0, 0), box(0.94, 0.12, 0.64, x, 0.06, 0));
      doors.push(box(0.84, 1.8, 0.02, x, 1.04, 0.31));
      screens.push(box(0.32, 0.22, 0.01, x - 0.18, 1.55, 0.325), box(0.5, 0.06, 0.01, x + 0.05, 1.1, 0.325), box(0.5, 0.06, 0.01, x + 0.05, 0.95, 0.325));
      poles.push(cyl(0.02, 0.3, x + 0.3, 2.15, 0, 6));
    }
    return { bodies: merged(bodies), doors: merged(doors), screens: merged(screens), poles: merged(poles) };
  }, []);
  const lamps = useRef();
  const lampGeo = useMemo(() => cyl(0.05, 0.1, 0, 0, 0, 10), []);
  const lampMat = useMemo(() => m.custom('stack', '#ffffff', 'lamp'), [m]);
  const col = useMemo(() => ({ g: new THREE.Color(C.green), y: new THREE.Color(C.yellow), off: new THREE.Color(C.lampOff) }), []);
  const BLINK = { 2: [5.1, 0.3], 5: [6.6, 2.1], 8: [4.3, 1.2] };
  const placed = useRef(false), lastKey = useRef('');
  useFrame(() => {
    const L = lamps.current; if (!L) return;
    if (!placed.current) {
      placed.current = true;
      for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { tmp.position.set(-((N - 1) * P) / 2 + i * P + 0.3, 2.35 + j * 0.11, 0); tmp.updateMatrix(); L.setMatrixAt(i * 3 + j, tmp.matrix); }
      L.instanceMatrix.needsUpdate = true; L.computeBoundingSphere();
    }
    let key = '';
    for (let i = 0; i < N; i++) {
      const b = BLINK[i], yellow = b && ((world.t + b[1]) % b[0]) / b[0] > 0.62;
      key += yellow ? 'y' : 'g';
      L.setColorAt(i * 3, yellow ? col.off : col.g); L.setColorAt(i * 3 + 1, yellow ? col.y : col.off); L.setColorAt(i * 3 + 2, col.off);
    }
    if (key !== lastKey.current) { lastKey.current = key; L.instanceColor.needsUpdate = true; }
  });
  return (
    <group position={position}>
      <mesh geometry={g.bodies} material={m.body} castShadow receiveShadow raycast={noRay} />
      <mesh geometry={g.doors} material={m.light} raycast={noRay} />
      <mesh geometry={g.screens} material={m.screen} raycast={noRay} />
      <mesh geometry={g.poles} material={m.dark} raycast={noRay} />
      <instancedMesh ref={lamps} args={[lampGeo, lampMat, N * 3]} raycast={noRay} frustumCulled={false} />
    </group>
  );
}

// Control desk: three screens toward the floor, a chair, a keyboard
export function Desk({ position }) {
  const m = mats('desk');
  const scr = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 80; const g = c.getContext('2d');
    g.fillStyle = C.dark; g.fillRect(0, 0, 128, 80); g.fillStyle = C.rule; for (let i = 0; i < 6; i++) g.fillRect(8, 8 + i * 11, 60 + ((i * 37) % 40), 5);
    g.strokeStyle = C.blue; g.lineWidth = 2; g.beginPath(); g.moveTo(80, 60); for (let x = 80; x < 122; x += 6) g.lineTo(x, 60 - ((x * 13) % 30)); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  const scrMat = useMemo(() => m.custom('scr', '#ffffff', 'lamp', { map: scr }), [m, scr]);
  const g = useMemo(() => ({
    desk: merged([box(3.6, 0.06, 1.0, 0, 0.76, 0), box(0.06, 0.74, 0.9, -1.75, 0.37, 0), box(0.06, 0.74, 0.9, 1.75, 0.37, 0), box(3.5, 0.5, 0.04, 0, 0.45, -0.45)]),
    mons: merged([-1.1, 0, 1.1].flatMap(x => [box(0.9, 0.55, 0.05, x, 1.25, -0.25), box(0.05, 0.3, 0.05, x, 0.92, -0.25), box(0.3, 0.02, 0.2, x, 0.79, -0.25)])),
    chair: merged([box(0.5, 0.08, 0.5, 0, 0.5, 0), box(0.5, 0.55, 0.07, 0, 0.82, 0.25), cyl(0.03, 0.42, 0, 0.27, 0, 8), ...[0, 1, 2, 3, 4].map(i => box(0.32, 0.03, 0.04, Math.cos(i * 1.256) * 0.16, 0.05, Math.sin(i * 1.256) * 0.16, -i * 1.256))]),
  }), []);
  return (
    <group position={position}>
      <mesh geometry={g.desk} material={m.body} castShadow receiveShadow raycast={noRay} />
      <mesh geometry={g.mons} material={m.dark} castShadow raycast={noRay} />
      {[-1.1, 0, 1.1].map(x => <mesh key={x} position={[x, 1.25, -0.22]} material={scrMat} raycast={noRay}><planeGeometry args={[0.84, 0.5]} /></mesh>)}
      <mesh geometry={g.chair} position={[0.2, 0, 0.75]} material={m.dark} castShadow raycast={noRay} />
    </group>
  );
}

// The pallet carrier on its loop: steady along the straights, slower round the corners, a short stop at each dock
function loopPath() {
  const { x, z, zBack, r } = AGV_LOOP, pts = [];
  const corner = (cx, cz, a0) => { for (let i = 0; i <= 6; i++) { const a = a0 + i * Math.PI / 12; pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } };
  corner(x - r, z - r, 0); corner(-x + r, z - r, Math.PI / 2); corner(-x + r, zBack + r, Math.PI); corner(x - r, zBack + r, Math.PI * 1.5);
  pts.push(pts[0]);
  let total = 0; const segs = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push([pts[i - 1], pts[i], total, l]); total += l; }
  return { total, at(s) { s = ((s % total) + total) % total; const sg = segs.find(q => s <= q[2] + q[3]) || segs.at(-1), k = (s - sg[2]) / sg[3]; return [sg[0][0] + (sg[1][0] - sg[0][0]) * k, sg[0][1] + (sg[1][1] - sg[0][1]) * k, Math.atan2(sg[1][0] - sg[0][0], sg[1][1] - sg[0][1])]; } };
}
export const AGV_PATH = loopPath();
export function Agv() {
  const m = mats('agv');
  const ref = useRef(), beacon = useRef(), st = useRef({ s: 18 });
  const g = useMemo(() => ({
    body: merged([box(1.8, 0.32, 1.2, 0, 0.22, 0), box(1.84, 0.06, 1.24, 0, 0.4, 0)]),
    band: merged([box(1.82, 0.08, 1.22, 0, 0.18, 0)]),
    load: merged([box(1.2, 0.14, 1.0, 0, 0.5, 0), ...[0, 1, 2, 3, 4, 5].map(i => box(0.52, 0.3, 0.46, -0.27 + (i % 2) * 0.54, 0.73 + Math.floor(i / 4) * 0.32, -0.24 + (Math.floor(i / 2) % 2) * 0.48))]),
  }), []);
  const lamp = useMemo(() => m.custom('beacon', C.yellow, 'lamp'), [m]);
  useFrame(() => {
    // A short stop at two docks on each lap, as a carrier waits to be loaded
    const s0 = st.current.s % AGV_PATH.total, dock = [20, 70].find(d => s0 >= d && s0 < d + 0.5);
    st.current.wait = dock != null ? (st.current.wait ?? 3) - world.dt : 3;
    if (dock == null || st.current.wait <= 0) st.current.s += 1.6 * world.dt;
    if (st.current.wait <= 0 && dock != null) st.current.s = dock + 0.5;
    const [x, z, a] = AGV_PATH.at(st.current.s);
    if (ref.current) { ref.current.position.set(x, 0, z); ref.current.rotation.y = a + Math.PI / 2; }
    if (beacon.current) beacon.current.visible = Math.floor(world.t * 2) % 2 === 0 || !world.playing;
    world.anchors.get('agv')?.set(x, 2.0, z);
  });
  return (
    <group ref={ref}>
      <mesh geometry={g.body} material={m.light} castShadow raycast={noRay} />
      <mesh geometry={g.band} material={m.wire} raycast={noRay} />
      <mesh geometry={g.load} material={m.box} castShadow raycast={noRay} />
      <mesh ref={beacon} position={[0.75, 0.5, 0.45]} material={lamp} raycast={noRay}><cylinderGeometry args={[0.05, 0.05, 0.1, 10]} /></mesh>
    </group>
  );
}

// A forklift going back and forth between the dock door and the racks, forks up at the rack end
export function Forklift() {
  const m = mats('forklift');
  const ref = useRef(), forks = useRef();
  const g = useMemo(() => ({
    body: merged([box(1.3, 0.7, 1.0, 0, 0.55, 0), box(0.5, 0.5, 0.9, -0.5, 1.05, 0)]),
    cage: merged([box(0.05, 1.2, 0.05, 0.25, 1.5, 0.45), box(0.05, 1.2, 0.05, 0.25, 1.5, -0.45), box(0.05, 1.2, 0.05, -0.55, 1.5, 0.45), box(0.05, 1.2, 0.05, -0.55, 1.5, -0.45), box(0.9, 0.05, 1.0, -0.15, 2.1, 0), box(0.1, 2.2, 0.08, 0.72, 1.1, 0.3), box(0.1, 2.2, 0.08, 0.72, 1.1, -0.3)]),
    wheels: merged([cyl(0.2, 0.15, 0.45, 0.2, 0.5, 12, 'z'), cyl(0.2, 0.15, 0.45, 0.2, -0.5, 12, 'z'), cyl(0.18, 0.15, -0.45, 0.18, 0.5, 12, 'z'), cyl(0.18, 0.15, -0.45, 0.18, -0.5, 12, 'z')]),
    forks: merged([box(0.9, 0.05, 0.1, 1.2, 0, 0.25), box(0.9, 0.05, 0.1, 1.2, 0, -0.25), box(0.06, 0.6, 0.7, 0.78, 0.3, 0), box(1.2, 0.14, 1.0, 1.2, 0.1, 0), box(0.52, 0.3, 0.46, 1.0, 0.32, 0.24), box(0.52, 0.3, 0.46, 1.0, 0.32, -0.24), box(0.52, 0.3, 0.46, 1.5, 0.32, 0.24)]),
  }), []);
  useFrame(() => {
    const cyc = 22, c = (world.t % cyc) / cyc;
    // drive out 0 to 0.4, lift 0.4 to 0.5, hold, lower 0.55 to 0.65, drive back 0.65 to 1
    const k = c < 0.4 ? ease(c / 0.4) : c < 0.65 ? 1 : 1 - ease((c - 0.65) / 0.35);
    const lift = c < 0.4 ? 0 : c < 0.5 ? (c - 0.4) / 0.1 : c < 0.55 ? 1 : c < 0.65 ? 1 - (c - 0.55) / 0.1 : 0;
    if (ref.current) { ref.current.position.set(-24 + k * 9, 0, -11.9); ref.current.rotation.y = 0; }
    if (forks.current) forks.current.position.y = 0.12 + lift * 1.2;
  });
  return (
    <group ref={ref}>
      <mesh geometry={g.body} material={m.yellow} castShadow raycast={noRay} />
      <mesh geometry={g.cage} material={m.dark} castShadow raycast={noRay} />
      <mesh geometry={g.wheels} material={m.dark} raycast={noRay} />
      <group ref={forks}><mesh geometry={g.forks} material={m.steel} castShadow raycast={noRay} /></group>
    </group>
  );
}

// Pallets of cases, cones, a tool cart, a cable reel and a ladder
export function Props() {
  const m = mats('props');
  const g = useMemo(() => {
    const pal = [], cases = [], wrap = [], cones = [], stripes = [], cart = [], cartDark = [], reel = [], ladder = [];
    const palletAt = (x, z, rows, wrapped) => {
      pal.push(box(1.2, 0.14, 1.0, x, 0.07, z));
      if (wrapped) wrap.push(box(1.16, rows * 0.32, 0.96, x, 0.14 + rows * 0.16, z));
      else for (let r = 0; r < rows; r++) for (let c = 0; c < 4; c++) cases.push(box(0.52, 0.3, 0.46, x - 0.27 + (c % 2) * 0.54, 0.3 + r * 0.32, z - 0.24 + Math.floor(c / 2) * 0.48));
    };
    // Empty pallets stacked at the front left, wrapped pallets waiting at the front right
    for (let i = 0; i < 6; i++) for (let h = 0; h < 4 + (i % 3); h++) pal.push(box(1.2, 0.14, 1.0, -21 + i * 1.5, 0.07 + h * 0.15, 16.4));
    for (let i = 0; i < 6; i++) palletAt(13 + i * 1.5, 16.4, 2 + (i % 2), true);
    for (let i = 0; i < 3; i++) palletAt(-26.5 + i * 1.5, -5.6, 2 + i % 2, false);
    palletAt(25.4, 8.6, 3, false); palletAt(25.4, 10.0, 2, true);
    for (const [x, z] of [[-3.2, -2.2], [-2.6, -2.5], [8.2, 5.4], [-17, -15.6], [-15.4, -15.6], [24, -12.8]]) {
      cones.push(cyl(0.02, 0.02, x, 0.01, z, 4), new THREE.ConeGeometry(0.16, 0.5, 14).translate(x, 0.27, z), box(0.4, 0.03, 0.4, x, 0.015, z));
      stripes.push(cyl(0.11, 0.07, x, 0.3, z, 14));
    }
    // Tool cart by the cabinet row
    const cx = -6.2, cz = -6.4;
    cart.push(box(1.0, 0.04, 0.5, cx, 0.35, cz), box(1.0, 0.04, 0.5, cx, 0.65, cz), box(1.0, 0.04, 0.5, cx, 0.95, cz), box(0.04, 0.4, 0.5, cx + 0.55, 1.1, cz));
    for (const [dx, dz] of [[-0.47, -0.22], [0.47, -0.22], [-0.47, 0.22], [0.47, 0.22]]) { cart.push(box(0.03, 0.95, 0.03, cx + dx, 0.55, cz + dz)); cartDark.push(cyl(0.06, 0.04, cx + dx, 0.06, cz + dz, 10, 'z')); }
    cartDark.push(box(0.3, 0.12, 0.2, cx - 0.2, 1.03, cz), box(0.2, 0.08, 0.15, cx + 0.2, 0.71, cz));
    // Cable reel
    reel.push(cyl(0.55, 0.06, 7.6, 0.55, -7.5, 20, 'z').translate(0, 0, -0.25), cyl(0.55, 0.06, 7.6, 0.55, -7.5, 20, 'z').translate(0, 0, 0.25), cyl(0.36, 0.5, 7.6, 0.55, -7.5, 18, 'z'));
    // Ladder leaning on the cabinet row's end
    for (const dz of [-0.22, 0.22]) { const r = new THREE.BoxGeometry(0.06, 3.0, 0.06); r.rotateZ(0.28); r.translate(8.1, 1.45, -6.0 + dz); ladder.push(r); }
    for (let i = 0; i < 8; i++) { const r = new THREE.BoxGeometry(0.04, 0.04, 0.44); r.translate(8.1 + 0.4 - i * 0.1, 0.25 + i * 0.36, -6.0); ladder.push(r); }
    return { pal: merged(pal), cases: merged(cases), wrap: merged(wrap), cones: merged(cones), stripes: merged(stripes), cart: merged(cart), cartDark: merged(cartDark), reel: merged(reel), ladder: merged(ladder) };
  }, []);
  return (
    <group>
      <mesh geometry={g.pal} material={m.steel} castShadow receiveShadow raycast={noRay} />
      <mesh geometry={g.cases} material={m.box} castShadow receiveShadow raycast={noRay} />
      <mesh geometry={g.wrap} material={m.custom('wrap', '#D9D4CC', 'std', { roughness: 0.35 })} castShadow raycast={noRay} />
      <mesh geometry={g.cones} material={m.yellow} castShadow raycast={noRay} />
      <mesh geometry={g.stripes} material={m.light} raycast={noRay} />
      <mesh geometry={g.cart} material={m.wire} castShadow raycast={noRay} />
      <mesh geometry={g.cartDark} material={m.dark} raycast={noRay} />
      <mesh geometry={g.reel} material={m.steelLight} castShadow raycast={noRay} />
      <mesh geometry={g.ladder} material={m.yellow} castShadow raycast={noRay} />
    </group>
  );
}
