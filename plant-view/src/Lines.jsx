// Scenery lines: they move on loops in the browser and no PLC drives them. Each is labelled as scenery on its tag,
// its card and in the overview. Timings are calm on purpose.
import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { box, cyl, merged, ease } from './geo.js';
import { mats, C } from './mats.js';
import { world } from './world.js';
import { beltFrame, beltTexture, noRay } from './parts.jsx';

const tmp = new THREE.Object3D();
const CARTON = [0.42, 0.3, 0.38];
// A polyline route: [[x, z], ...] with its cumulative lengths
function route(points) {
  const segs = []; let total = 0;
  for (let i = 1; i < points.length; i++) { const [ax, az] = points[i - 1], [bx, bz] = points[i], l = Math.hypot(bx - ax, bz - az); segs.push({ ax, az, bx, bz, l, s: total }); total += l; }
  return { segs, total, at(s, out) { const g = segs.find(q => s <= q.s + q.l) || segs.at(-1), k = Math.min(1, Math.max(0, (s - g.s) / g.l)); out.x = g.ax + (g.bx - g.ax) * k; out.z = g.az + (g.bz - g.az) * k; out.ang = Math.atan2(g.bx - g.ax, g.bz - g.az); return out; } };
}
// A static belt between two points on the floor, top at h, with its scrolling surface
function BeltPiece({ m, from, to, h = 0.8, width = 0.7, speed = 0.45, still }) {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]), ang = Math.atan2(-(to[1] - from[1]), to[0] - from[0]);
  const frame = useMemo(() => beltFrame(len, width, h), [len, width, h]);
  const tex = useMemo(() => beltTexture(len), [len]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), [tex]);
  useMemo(() => { mat.userData.base = new THREE.Color('#ffffff'); m[`b${Math.random()}`] = mat; }, [m, mat]);
  useFrame(() => { if (!still) tex.offset.x -= (speed * world.dt) / 0.5; });
  return (
    <group position={[from[0], 0, from[1]]} rotation={[0, ang, 0]}>
      <mesh geometry={frame} material={m.steel} castShadow receiveShadow raycast={noRay} />
      <mesh position={[len / 2, h + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat} receiveShadow raycast={noRay}><planeGeometry args={[len, width]} /></mesh>
    </group>
  );
}

// Cartons spaced along routes. pick(i) chooses the route of carton i. h: top of the belt.
function Cartons({ m, routes, count, spacing, speed, pick = () => 0, h = 0.8, tape, endHide = 0.4, size = CARTON }) {
  const ref = useRef(), tapeRef = useRef();
  const geo = useMemo(() => new THREE.BoxGeometry(...size), [size]);
  const tapeGeo = useMemo(() => new THREE.BoxGeometry(size[0] * 0.18, 0.012, size[2] * 1.01), [size]);
  const st = useRef({ s: 0 }), p = useMemo(() => ({}), []);
  useFrame(() => {
    st.current.s += speed * world.dt;
    for (let i = 0; i < count; i++) {
      const seq = Math.floor((st.current.s + i * spacing) / (count * spacing)), r = routes[pick(i + seq * count) % routes.length];
      const s = (st.current.s + i * spacing) % (count * spacing);
      const vis = s < r.total;
      r.at(Math.min(s, r.total), p);
      const k = !vis ? 0.0001 : Math.max(0.0001, Math.min(1, s / 0.3, (r.total - s) / endHide));
      tmp.position.set(p.x, h + size[1] / 2, p.z); tmp.rotation.set(0, p.ang, 0); tmp.scale.setScalar(k); tmp.updateMatrix();
      ref.current.setMatrixAt(i, tmp.matrix);
      if (tapeRef.current) {
        const sealed = tape ? tape(p, s, r) : false;
        tmp.position.y = h + size[1] + 0.006; tmp.scale.setScalar(sealed ? k : 0.0001); tmp.updateMatrix(); tapeRef.current.setMatrixAt(i, tmp.matrix);
      }
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (tapeRef.current) tapeRef.current.instanceMatrix.needsUpdate = true;
  });
  return (<>
    <instancedMesh ref={ref} args={[geo, m.box, count]} castShadow frustumCulled={false} raycast={noRay} />
    {tape && <instancedMesh ref={tapeRef} args={[tapeGeo, m.tape, count]} frustumCulled={false} raycast={noRay} />}
  </>);
}

// Junction: an infeed toward the viewer, a roller table where every third carton is pushed to a side spur
export function Junction({ position }) {
  const m = mats('junction');
  const routes = useMemo(() => [route([[0, -4.4], [0, 4.4]]), route([[0, -4.4], [0, 0], [-2.4, 0]])], []);
  const rollers = useRef(), pusher = useRef();
  const rollerGeo = useMemo(() => cyl(0.05, 0.7, 0, 0, 0, 10, 'x'), []);
  const table = useMemo(() => merged([box(0.9, 0.06, 1.6, 0, 0.72, 0), box(0.06, 0.7, 0.06, -0.4, 0.35, -0.7), box(0.06, 0.7, 0.06, 0.4, 0.35, -0.7), box(0.06, 0.7, 0.06, -0.4, 0.35, 0.7), box(0.06, 0.7, 0.06, 0.4, 0.35, 0.7), box(0.08, 0.5, 1.4, 0.55, 1.0, 0)]), []);
  const bin = useMemo(() => merged([box(1.0, 0.05, 1.0, -2.9, 0.4, 0), box(1.0, 0.5, 0.05, -2.9, 0.65, 0.5), box(1.0, 0.5, 0.05, -2.9, 0.65, -0.5), box(0.05, 0.5, 1.0, -3.4, 0.65, 0)]), []);
  const spin = useRef(0);
  useFrame(() => {
    spin.current += world.dt * 6;
    for (let i = 0; i < 10; i++) { tmp.position.set(0, 0.78, -0.72 + i * 0.16); tmp.rotation.set(spin.current, 0, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); rollers.current.setMatrixAt(i, tmp.matrix); }
    rollers.current.instanceMatrix.needsUpdate = true;
    // The pusher sweeps across every third carton's arrival (cartons every 1.5 s at 0.45 m/s)
    const phase = (world.t * 0.45 / 1.5) % 3, k = phase > 2.55 && phase < 2.95 ? Math.sin((phase - 2.55) / 0.4 * Math.PI) : 0;
    if (pusher.current) pusher.current.position.x = 0.5 - k * 0.9;
  });
  return (
    <group position={position}>
      <BeltPiece m={m} from={[0, -4.4]} to={[0, -0.8]} />
      <BeltPiece m={m} from={[0, 0.8]} to={[0, 4.4]} />
      <BeltPiece m={m} from={[-0.5, 0]} to={[-2.4, 0]} speed={0.45} />
      <mesh geometry={table} material={m.steel} castShadow receiveShadow raycast={noRay} />
      <instancedMesh ref={rollers} args={[rollerGeo, m.steelLight, 10]} frustumCulled={false} raycast={noRay} />
      <mesh ref={pusher} position={[0.5, 1.0, 0]} material={m.yellow} castShadow raycast={noRay}><boxGeometry args={[0.06, 0.32, 0.8]} /></mesh>
      <mesh geometry={bin} material={m.steel} castShadow receiveShadow raycast={noRay} />
      <Cartons m={m} routes={routes} count={6} spacing={1.5} speed={0.45} pick={i => (i % 3 === 2 ? 1 : 0)} />
    </group>
  );
}

// Packing: cases away from the viewer through a case packer and a tape sealer, then a right-angle transfer
export function Packing({ position }) {
  const m = mats('packing');
  const routes = useMemo(() => [route([[0, 5.0], [0, -4.6], [2.6, -4.6]])], []);
  const plunger = useRef(), roll = useRef();
  const packer = useMemo(() => merged([
    box(0.08, 2.2, 0.08, -0.6, 1.1, 2.6), box(0.08, 2.2, 0.08, 0.6, 1.1, 2.6), box(0.08, 2.2, 0.08, -0.6, 1.1, 4.0), box(0.08, 2.2, 0.08, 0.6, 1.1, 4.0),
    box(1.3, 0.12, 1.5, 0, 2.2, 3.3), box(0.04, 1.2, 1.4, -0.62, 1.55, 3.3),
  ]), []);
  const sealer = useMemo(() => merged([box(0.1, 1.5, 0.3, -0.55, 0.75, -1.6), box(0.1, 1.5, 0.3, 0.55, 0.75, -1.6), box(1.2, 0.2, 0.4, 0, 1.45, -1.6)]), []);
  useFrame(() => {
    // One case every 3.3 s. The plunger drops while a case sits under it.
    const c = (world.t % 3.3) / 3.3, k = c < 0.25 ? ease(c / 0.25) : c < 0.5 ? 1 - ease((c - 0.25) / 0.25) : 0;
    if (plunger.current) plunger.current.position.y = 2.0 - k * 0.75;
    if (roll.current) roll.current.rotation.x -= world.dt * 3;
  });
  return (
    <group position={position}>
      <BeltPiece m={m} from={[0, 5.0]} to={[0, -4.6]} speed={0.42} />
      <BeltPiece m={m} from={[0, -4.6]} to={[2.6, -4.6]} speed={0.42} />
      <mesh geometry={packer} material={m.body} castShadow receiveShadow raycast={noRay} />
      <mesh ref={plunger} position={[0, 2.0, 3.3]} material={m.steelLight} castShadow raycast={noRay}><boxGeometry args={[0.5, 0.5, 0.5]} /></mesh>
      <mesh geometry={sealer} material={m.body} castShadow raycast={noRay} />
      <mesh ref={roll} position={[0, 1.22, -1.6]} material={m.tape} raycast={noRay}><cylinderGeometry args={[0.14, 0.14, 0.12, 16]} /></mesh>
      <Cartons m={m} routes={routes} count={7} spacing={1.4} speed={0.42} tape={(p, s) => s > 6.6} />
    </group>
  );
}

// Palletizer: an arm on a pedestal picks cases off the transfer and builds a pallet, two layers of six, behind a fence
export function Palletizer({ position }) {
  const m = mats('palletizer');
  const yaw = useRef(), shoulder = useRef(), elbow = useRef(), held = useRef(), stack = useRef();
  const fence = useMemo(() => {
    const posts = [], rails = [];
    const run = (x1, z1, x2, z2, gap) => {
      const n = Math.round(Math.hypot(x2 - x1, z2 - z1) / 1.2);
      for (let i = 0; i <= n; i++) { const k = i / n, x = x1 + (x2 - x1) * k, z = z1 + (z2 - z1) * k; if (gap && Math.abs(k - 0.5) < 0.2) continue; posts.push(box(0.06, 2.0, 0.06, x, 1.0, z)); }
      const len = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(-(z2 - z1), x2 - x1);
      for (const y of [0.15, 1.0, 1.95]) { const g = new THREE.BoxGeometry(len, 0.04, 0.03); g.rotateY(a); g.translate((x1 + x2) / 2, y, (z1 + z2) / 2); rails.push(g); }
    };
    run(-2.3, -2.8, 2.3, -2.8); run(2.3, -2.8, 2.3, 2.8); run(2.3, 2.8, -2.3, 2.8, true); run(-2.3, 2.8, -2.3, -1.4);
    return { posts: merged(posts), rails: merged(rails) };
  }, []);
  const mesh = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
    g.strokeStyle = '#ffffff'; g.lineWidth = 2; for (let i = 0; i <= 32; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 32); g.moveTo(0, i); g.lineTo(32, i); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 12); return t;
  }, []);
  const meshMat = useMemo(() => m.custom('mesh', C.steel, 'std', { map: mesh, alphaMap: mesh, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }), [m, mesh]);
  const pallet = useMemo(() => merged([box(1.2, 0.04, 1.0, 0, 0.13, 0), box(1.2, 0.04, 1.0, 0, 0.02, 0), ...[-0.5, 0, 0.5].map(x => box(0.12, 0.09, 1.0, x, 0.075, 0))]), []);
  const caseGeo = useMemo(() => new THREE.BoxGeometry(0.38, 0.28, 0.32), []);
  const PICK = -1.9, PLACE = 0.9;
  useFrame(() => {
    const cyc = 6, t = world.t, n = Math.floor(t / cyc) % 13, c = (t % cyc) / cyc;
    // grip at the pick (c 0 to 0.15), lift and turn (to 0.55), lower and release at the pallet (to 0.7), return
    let a, lift;
    if (c < 0.15) { a = PICK; lift = 1 - ease(c / 0.15) * 0 - (c < 0.08 ? 0 : 0); lift = c < 0.08 ? 1 - c / 0.08 : (c - 0.08) / 0.07; }
    else if (c < 0.55) { a = PICK + (PLACE - PICK) * ease((c - 0.15) / 0.4); lift = 1; }
    else if (c < 0.7) { a = PLACE; lift = c < 0.62 ? 1 - (c - 0.55) / 0.07 : (c - 0.62) / 0.08; }
    else { a = PLACE + (PICK - PLACE) * ease((c - 0.7) / 0.3); lift = 1; }
    lift = Math.min(1, Math.max(0, lift));
    if (yaw.current) yaw.current.rotation.y = a;
    if (shoulder.current) shoulder.current.rotation.z = -0.55 + lift * 0.35;
    if (elbow.current) elbow.current.rotation.z = 1.25 - lift * 0.45;
    if (held.current) held.current.visible = c > 0.1 && c < 0.6;
    if (stack.current) {
      const placed = n + (c > 0.62 ? 1 : 0);
      for (let i = 0; i < 12; i++) {
        const layer = Math.floor(i / 6), j = i % 6;
        tmp.position.set(-0.4 + (j % 3) * 0.4, 0.29 + layer * 0.29, -0.17 + Math.floor(j / 3) * 0.34); tmp.rotation.set(0, 0, 0);
        tmp.scale.setScalar(i < placed && placed < 13 ? 1 : 0.0001); tmp.updateMatrix(); stack.current.setMatrixAt(i, tmp.matrix);
      }
      stack.current.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group position={position}>
      <mesh geometry={fence.posts} material={m.yellow} castShadow raycast={noRay} />
      <mesh geometry={fence.rails} material={m.yellow} raycast={noRay} />
      {[[0, -2.8, 0], [2.3, 0, Math.PI / 2], [-2.3, 0.7, Math.PI / 2]].map(([x, z, r], i) => (
        <mesh key={i} position={[x, 1.05, z]} rotation={[0, r, 0]} material={meshMat} raycast={noRay}><planeGeometry args={[i ? (i === 2 ? 4.2 : 5.6) : 4.6, 1.8]} /></mesh>
      ))}
      <mesh position={[0, 0.25, 0]} material={m.dark} castShadow raycast={noRay}><cylinderGeometry args={[0.35, 0.45, 0.5, 20]} /></mesh>
      <group ref={yaw} position={[0, 0.5, 0]}>
        <mesh position={[0, 0.2, 0]} material={m.yellow} castShadow raycast={noRay}><cylinderGeometry args={[0.3, 0.32, 0.4, 20]} /></mesh>
        <group ref={shoulder} position={[0.1, 0.5, 0]}>
          <mesh position={[0.6, 0, 0]} material={m.yellow} castShadow raycast={noRay}><boxGeometry args={[1.3, 0.24, 0.26]} /></mesh>
          <group ref={elbow} position={[1.2, 0, 0]}>
            <mesh position={[0.5, 0, 0]} material={m.yellow} castShadow raycast={noRay}><boxGeometry args={[1.1, 0.18, 0.2]} /></mesh>
            <group position={[1.05, 0, 0]}>
              <mesh position={[0, -0.25, 0]} material={m.dark} raycast={noRay}><boxGeometry args={[0.12, 0.5, 0.12]} /></mesh>
              <mesh position={[0, -0.52, 0]} material={m.steel} raycast={noRay}><boxGeometry args={[0.42, 0.05, 0.36]} /></mesh>
              <mesh ref={held} position={[0, -0.7, 0]} geometry={caseGeo} material={m.box} castShadow raycast={noRay} />
            </group>
          </group>
        </group>
      </group>
      <group position={[1.1, 0, 0.9]}>
        <mesh geometry={pallet} material={m.steelLight} castShadow receiveShadow raycast={noRay} />
        <instancedMesh ref={stack} args={[caseGeo, m.box, 12]} castShadow frustumCulled={false} raycast={noRay} />
      </group>
    </group>
  );
}

// Bottling: bottles index along the belt in steps. Four nozzles drop to fill, then a capper turns the caps on.
export function Bottling({ position }) {
  const m = mats('bottling');
  const N = 22, PITCH = 0.5, L = 11;
  const bottleGeo = useMemo(() => merged([cyl(0.09, 0.32, 0, 0.16, 0, 12), cyl(0.04, 0.1, 0, 0.37, 0, 10)]), []);
  const capGeo = useMemo(() => cyl(0.05, 0.05, 0, 0.44, 0, 10), []);
  const filler = useMemo(() => merged([box(0.1, 2.2, 0.1, -1.0, 1.1, -0.5), box(0.1, 2.2, 0.1, 1.0, 1.1, -0.5), box(0.1, 2.2, 0.1, -1.0, 1.1, 0.5), box(0.1, 2.2, 0.1, 1.0, 1.1, 0.5), box(2.2, 0.3, 1.2, 0, 2.2, 0)]), []);
  const capper = useMemo(() => merged([box(0.1, 1.9, 0.1, -0.4, 0.95, -0.45), box(0.1, 1.9, 0.1, 0.4, 0.95, -0.45), box(1.0, 0.3, 1.0, 0, 1.9, -0.05), cyl(0.18, 0.7, 0, 2.3, -0.4, 14)]), []);
  const bottles = useRef(), caps = useRef(), nozzles = useRef(), head = useRef();
  useFrame(() => {
    const cyc = 4.2, step = Math.floor(world.t / cyc), c = (world.t % cyc) / cyc, move = c < 0.25 ? ease(c / 0.25) : 1;
    const off = (step + move) * PITCH * 4 % (N * PITCH);
    for (let i = 0; i < N; i++) {
      const x = (i * PITCH + off) % (N * PITCH), k = Math.max(0.0001, Math.min(1, x / 0.3, (L - x) / 0.3)), vis = x < L;
      tmp.position.set(x - L / 2, 0.8, 0); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(vis ? k : 0.0001); tmp.updateMatrix(); bottles.current.setMatrixAt(i, tmp.matrix);
      const capped = x > L / 2 + 0.9;
      tmp.scale.setScalar(vis && capped ? k : 0.0001); tmp.updateMatrix(); caps.current.setMatrixAt(i, tmp.matrix);
    }
    bottles.current.instanceMatrix.needsUpdate = true; caps.current.instanceMatrix.needsUpdate = true;
    const dip = c > 0.3 && c < 0.9 ? Math.min(1, (c - 0.3) / 0.08, (0.9 - c) / 0.08) : 0;
    if (nozzles.current) nozzles.current.position.y = -dip * 0.32;
    if (head.current) { head.current.position.y = 1.55 - dip * 0.2; head.current.rotation.y += world.dt * dip * 9; }
  });
  return (
    <group position={position}>
      <BeltPiece m={m} from={[-L / 2, 0]} to={[L / 2, 0]} width={0.4} speed={0} still />
      <mesh geometry={filler} position={[-1.2, 0, 0]} material={m.body} castShadow receiveShadow raycast={noRay} />
      <group ref={nozzles} position={[-1.2, 0, 0]}>
        {[0, 1, 2, 3].map(i => <mesh key={i} position={[-0.75 + i * 0.5, 1.75, 0]} material={m.steelLight} raycast={noRay}><cylinderGeometry args={[0.04, 0.04, 0.5, 8]} /></mesh>)}
      </group>
      <mesh geometry={capper} position={[1.4, 0, 0]} material={m.body} castShadow receiveShadow raycast={noRay} />
      <mesh ref={head} position={[1.4, 1.55, 0]} material={m.steelLight} raycast={noRay}><cylinderGeometry args={[0.09, 0.06, 0.3, 10]} /></mesh>
      <instancedMesh ref={bottles} args={[bottleGeo, m.light, N]} castShadow frustumCulled={false} raycast={noRay} />
      <instancedMesh ref={caps} args={[capGeo, m.wire, N]} frustumCulled={false} raycast={noRay} />
    </group>
  );
}
