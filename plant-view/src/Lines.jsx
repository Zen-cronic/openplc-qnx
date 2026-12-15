// Scenery lines: they move on loops in the browser and no PLC drives them. Each is labelled as scenery on its tag,
// its card and in the overview. Timings are calm on purpose.
import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { box, cyl, merged } from './geo.js';
import { mats, C } from './mats.js';
import { world } from './world.js';
import { beltFrame, beltTexture, noRay, cover, POCKET } from './parts.jsx';
import { BELT, CASE, TOP, TAPE, HEAD, PRESS_Z, SEAL_Z, START, FEED_Z, CORNER, END, PICK, LOAD,
  UPPER, FORE, WRIST, ramp, packingAt, onBelt, robotAt, palletSlot, joints } from './packing.js';

const tmp = new THREE.Object3D();
function instance(mesh, i, x, y, z, length = 1) {
  tmp.position.set(x, y, z); tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, length);
  tmp.updateMatrix(); mesh.setMatrixAt(i, tmp.matrix);
}
function finish(mesh, count) {
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
}

// A belt between two points on the floor. The marks travel the same metres as the loads.
function BeltPiece({ m, from, to, width = 0.7, travel, feed, receive, clearance }) {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]), ang = Math.atan2(-(to[1] - from[1]), to[0] - from[0]);
  const frame = useMemo(() => merged([beltFrame(len, width, 0.8),
    ...(feed ? cover(0, 0.8, width, -1, clearance) : []),
    ...(receive ? cover(len, 0.8, width, 1, clearance) : [])]), [len, width, feed, receive, clearance]);
  const tex = useMemo(() => beltTexture(len), [len]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), [tex]);
  useMemo(() => { mat.userData.base = new THREE.Color('#ffffff'); m[`b${Math.random()}`] = mat; }, [m, mat]);
  useFrame(() => { tex.offset.x = -(travel(world.t) * tex.repeat.x / len) % 1; });
  return (
    <group position={[from[0], 0, from[1]]} rotation={[0, ang, 0]}>
      <mesh geometry={frame} material={m.steel} castShadow receiveShadow raycast={noRay} />
      <mesh position={[len / 2, BELT, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat} receiveShadow raycast={noRay}><planeGeometry args={[len, width]} /></mesh>
    </group>
  );
}

const junctionTravel = t => t * 0.45;
const GAP = 1.5, STRAIGHT = 4.4, SPUR = 2.4;
const CONTACT = CASE[0] / 2 + 0.03;

// Junction: an infeed toward the viewer, a roller table where every third carton is pushed to a side spur
export function Junction({ position }) {
  const m = mats('junction');
  const rollers = useRef(), pusher = useRef(), cartons = useRef();
  const caseGeo = useMemo(() => new THREE.BoxGeometry(...CASE), []);
  const rollerGeo = useMemo(() => cyl(0.05, 0.7, 0, 0, 0, 10, 'x'), []);
  const table = useMemo(() => merged([box(0.9, 0.06, 1.6, 0, 0.67, 0), box(0.06, 0.7, 0.06, -0.4, 0.35, -0.7), box(0.06, 0.7, 0.06, 0.4, 0.35, -0.7), box(0.06, 0.7, 0.06, -0.4, 0.35, 0.7), box(0.06, 0.7, 0.06, 0.4, 0.35, 0.7), box(0.08, 0.5, 1.4, 0.55, 1.0, 0)]), []);
  const bin = useMemo(() => merged([box(1.0, 0.05, 1.0, -2.9, 0.4, 0), box(1.0, 0.5, 0.05, -2.9, 0.65, 0.5), box(1.0, 0.5, 0.05, -2.9, 0.65, -0.5), box(0.05, 0.5, 1.0, -3.4, 0.65, 0)]), []);
  useFrame(() => {
    const s = junctionTravel(world.t), phase = s % (3 * GAP);
    for (let i = 0; i < 10; i++) {
      tmp.position.set(0, BELT - 0.05, -0.72 + i * 0.16); tmp.rotation.set(s / 0.05, 0, 0);
      tmp.scale.setScalar(1); tmp.updateMatrix(); rollers.current.setMatrixAt(i, tmp.matrix);
    }
    rollers.current.instanceMatrix.needsUpdate = true;
    // Close the free gap, follow the case until the spur takes it, then clear the next arrival.
    const approach = ramp(phase - 3 * GAP + 0.35, 0.35);
    const stroke = 0.5, rest = 0.46;
    pusher.current.position.x = phase < stroke ? CONTACT - phase
      : CONTACT - stroke + (rest - CONTACT + stroke) * ramp(phase - stroke, 0.35) - (rest - CONTACT) * approach;
    let count = 0;
    for (let i = -3; i <= 6; i++) {
      const d = phase - i * GAP, divert = i % 3 === 0 && d >= 0;
      if (d < -STRAIGHT - POCKET || d > (divert ? SPUR : STRAIGHT) + POCKET) continue;
      instance(cartons.current, count++, divert ? -d : 0, BELT + CASE[1] / 2, divert ? 0 : d);
    }
    finish(cartons.current, count);
  });
  return (
    <group position={position}>
      <BeltPiece m={m} from={[0, -STRAIGHT]} to={[0, -0.8]} travel={junctionTravel} feed />
      <BeltPiece m={m} from={[0, 0.8]} to={[0, STRAIGHT]} travel={junctionTravel} receive />
      <BeltPiece m={m} from={[-0.5, 0]} to={[-SPUR, 0]} travel={junctionTravel} receive />
      <mesh geometry={table} material={m.steel} castShadow receiveShadow raycast={noRay} />
      <instancedMesh ref={rollers} args={[rollerGeo, m.steelLight, 10]} frustumCulled={false} raycast={noRay} />
      <mesh ref={pusher} position={[0.46, 1.0, 0]} material={m.yellow} castShadow raycast={noRay}><boxGeometry args={[0.06, 0.32, 0.8]} /></mesh>
      <mesh geometry={bin} material={m.steel} castShadow receiveShadow raycast={noRay} />
      <instancedMesh ref={cartons} args={[caseGeo, m.box, 7]} castShadow frustumCulled={false} raycast={noRay} />
    </group>
  );
}

const packTravel = t => packingAt(t).travel;

const rollRadius = 0.14;

// Packing: a case dwells under the head, crosses the tape roll and transfers sideways to the robot.
export function Packing({ position }) {
  const m = mats('packing');
  const plunger = useRef(), roll = useRef(), cartons = useRef(), tape = useRef();
  const packer = useMemo(() => merged([
    ...[-1, 1].flatMap(side => [
      box(0.04, 0.8, 0.48, side * 0.24, 0.4, FEED_Z),
      box(0.44, 0.8, 0.04, 0, 0.4, FEED_Z + side * 0.22),
    ]),
    box(0.08, 2.2, 0.08, -0.6, 1.1, 2.6), box(0.08, 2.2, 0.08, 0.6, 1.1, 2.6), box(0.08, 2.2, 0.08, -0.6, 1.1, 4.0), box(0.08, 2.2, 0.08, 0.6, 1.1, 4.0),
    box(1.3, 0.12, 1.5, 0, 2.2, PRESS_Z), box(0.04, 1.2, 1.4, -0.62, 1.55, PRESS_Z),
  ]), []);
  const sealer = useMemo(() => merged([box(0.1, 1.5, 0.3, -0.55, 0.75, SEAL_Z), box(0.1, 1.5, 0.3, 0.55, 0.75, SEAL_Z), box(1.2, 0.2, 0.4, 0, 1.51, SEAL_Z)]), []);
  const caseGeo = useMemo(() => new THREE.BoxGeometry(...CASE), []);
  const strip = useMemo(() => new THREE.BoxGeometry(CASE[0] * 0.18, TAPE, CASE[2]), []);
  useFrame(() => {
    const state = packingAt(world.t);
    plunger.current.position.y = state.headY;
    roll.current.rotation.x = state.travel / rollRadius;
    let count = 0, strips = 0;
    onBelt(state, (x, z, bottom) => {
      instance(cartons.current, count++, x, bottom + CASE[1] / 2, z);
      // Lay only the part of the strip that has passed the roll.
      const length = Math.min(CASE[2], SEAL_Z - z + CASE[2] / 2);
      if (length > 0) instance(tape.current, strips++, x, TOP + TAPE / 2, z + (length - CASE[2]) / 2, length / CASE[2]);
    });
    finish(cartons.current, count);
    finish(tape.current, strips);
  });
  return (
    <group position={position}>
      <BeltPiece m={m} from={[0, START]} to={[0, CORNER]} travel={packTravel} />
      <BeltPiece m={m} from={[0, CORNER]} to={[END + CASE[0] / 2, CORNER]} travel={packTravel} />
      <mesh geometry={packer} material={m.body} castShadow receiveShadow raycast={noRay} />
      <mesh ref={plunger} position={[0, 2, PRESS_Z]} material={m.steelLight} castShadow raycast={noRay}><boxGeometry args={[0.5, HEAD, 0.5]} /></mesh>
      <mesh geometry={sealer} material={m.body} castShadow raycast={noRay} />
      <mesh ref={roll} position={[0, TOP + TAPE + rollRadius, SEAL_Z]} rotation={[0, 0, Math.PI / 2]} material={m.tape} raycast={noRay}><cylinderGeometry args={[rollRadius, rollRadius, 0.12, 16]} /></mesh>
      <instancedMesh ref={cartons} args={[caseGeo, m.box, PICK + 4]} castShadow frustumCulled={false} raycast={noRay} />
      <instancedMesh ref={tape} args={[strip, m.tape, PICK]} frustumCulled={false} raycast={noRay} />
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
    // Rim of the pallet lift. Its opening clears the deck on all four sides.
    for (const side of [-1, 1]) rails.push(box(1.44, 0.04, 0.04, 1.1, 0.02, 0.9 + side * 0.54),
      box(0.04, 0.04, 1.04, 1.1 + side * 0.7, 0.02, 0.9));
    return { posts: merged(posts), rails: merged(rails) };
  }, []);
  const mesh = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
    g.strokeStyle = '#ffffff'; g.lineWidth = 2; for (let i = 0; i <= 32; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 32); g.moveTo(0, i); g.lineTo(32, i); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 12); return t;
  }, []);
  const meshMat = useMemo(() => m.custom('mesh', C.steel, 'std', { map: mesh, alphaMap: mesh, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }), [m, mesh]);
  const pallet = useMemo(() => merged([box(1.32, 0.04, 1.0, 0, 0.13, 0), box(1.32, 0.04, 1.0, 0, 0.02, 0), ...[-0.5, 0, 0.5].map(x => box(0.12, 0.09, 1.0, x, 0.075, 0))]), []);
  const caseGeo = useMemo(() => merged([box(...CASE), box(CASE[0] * 0.18, TAPE, CASE[2], 0, (CASE[1] + TAPE) / 2, 0)]), []);
  const wrist = useRef(), grip = useRef(), deck = useRef();
  useFrame(() => {
    const state = robotAt(packingAt(world.t)), angles = joints(state);
    yaw.current.rotation.y = state.yaw;
    shoulder.current.rotation.z = angles.shoulder;
    elbow.current.rotation.z = angles.elbow;
    wrist.current.rotation.z = -angles.shoulder - angles.elbow;
    grip.current.rotation.y = -state.yaw;
    held.current.visible = state.held;
    deck.current.position.y = state.deckY;
    for (let i = 0; i < state.placed; i++) {
      const { x, y, z } = palletSlot(i);
      instance(stack.current, i, x, y + CASE[1] / 2, z);
    }
    finish(stack.current, state.placed);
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
          <group ref={elbow} position={[UPPER, 0, 0]}>
            <mesh position={[0.5, 0, 0]} material={m.yellow} castShadow raycast={noRay}><boxGeometry args={[1.1, 0.18, 0.2]} /></mesh>
            <group ref={wrist} position={[FORE, 0, 0]}>
              <group ref={grip}>
                <mesh position={[0, -0.25, 0]} material={m.dark} raycast={noRay}><boxGeometry args={[0.12, 0.5, 0.12]} /></mesh>
                <mesh position={[0, -0.52, 0]} material={m.steel} raycast={noRay}><boxGeometry args={[0.42, 0.05, 0.36]} /></mesh>
                <mesh ref={held} position={[0, -WRIST - TAPE - CASE[1] / 2, 0]} geometry={caseGeo} material={m.box} castShadow raycast={noRay} />
              </group>
            </group>
          </group>
        </group>
      </group>
      <group ref={deck}>
        <mesh position={[1.1, 0, 0.9]} geometry={pallet} material={m.steelLight} castShadow receiveShadow raycast={noRay} />
        <instancedMesh ref={stack} args={[caseGeo, m.box, LOAD]} castShadow frustumCulled={false} raycast={noRay} />
      </group>
    </group>
  );
}

// Bottling: bottles index along the belt in steps. Four nozzles drop to fill, then a capper turns the caps on.
const BATCH = 4, STEP = 0.5, FILL = -1.2, CAP = FILL + BATCH * STEP, PERIOD = 4.2;
const heads = Array.from({ length: BATCH }, (_, i) => (i - (BATCH - 1) / 2) * STEP);
const index = t => ramp(t / PERIOD % 1, 0.25);
const bottleTravel = t => (Math.floor(t / PERIOD) + index(t)) * BATCH * STEP;

export function Bottling({ position }) {
  const m = mats('bottling');
  const L = 11, N = Math.ceil((L + 2 * POCKET) / STEP);
  const bottleGeo = useMemo(() => merged([cyl(0.09, 0.32, 0, 0.16, 0, 12), cyl(0.04, 0.1, 0, 0.37, 0, 10)]), []);
  const capGeo = useMemo(() => cyl(0.05, 0.05, 0, 0.445, 0, 10), []);
  const filler = useMemo(() => merged([box(0.1, 2.2, 0.1, -1.0, 1.1, -0.5), box(0.1, 2.2, 0.1, 1.0, 1.1, -0.5), box(0.1, 2.2, 0.1, -1.0, 1.1, 0.5), box(0.1, 2.2, 0.1, 1.0, 1.1, 0.5), box(2.2, 0.3, 1.2, 0, 2.2, 0)]), []);
  const capper = useMemo(() => merged([box(0.1, 1.9, 0.1, -0.4, 0.95, -0.45), box(0.1, 1.9, 0.1, 0.4, 0.95, -0.45), box(1.9, 0.3, 1.0, 0, 1.9, -0.05), cyl(0.18, 0.7, 0, 2.3, -0.4, 14)]), []);
  const bottles = useRef(), caps = useRef(), nozzles = useRef(), head = useRef();
  const chucks = useMemo(() => merged(heads.map(x => cyl(0.09, 0.3, x, 0, 0, 10))), []);
  useFrame(() => {
    const c = world.t / PERIOD % 1;
    const dip = ramp(Math.min(c - 0.3, 0.9 - c), 0.08);
    nozzles.current.position.y = (BELT + 0.42 - 1.5) * dip;
    head.current.position.y = 1.58 + (BELT + 0.47 + 0.15 - 1.58) * dip;
    // At the end of the index slots 0..3 are under the capper. The caps
    // emerge from the chucks, then stay on the bottles when the chucks lift.
    const shift = (index(world.t) - 1) * BATCH;
    let count = 0, sealed = 0;
    for (let i = -N; i < N; i++) {
      const x = CAP + heads[0] + (i + shift) * STEP;
      if (Math.abs(x) > L / 2 + POCKET) continue;
      instance(bottles.current, count++, x, BELT, 0);
      if (i >= BATCH || (i >= 0 && c >= 0.38)) instance(caps.current, sealed++, x, BELT, 0);
    }
    if (c < 0.38) for (const x of heads) {
      instance(caps.current, sealed++, CAP + x, head.current.position.y - 0.62 + (1 - dip) * 0.08, 0);
    }
    finish(bottles.current, count);
    finish(caps.current, sealed);
  });
  return (
    <group position={position}>
      <BeltPiece m={m} from={[-L / 2, 0]} to={[L / 2, 0]} width={0.4} travel={bottleTravel} feed receive clearance={0.52} />
      <mesh geometry={filler} position={[FILL, 0, 0]} material={m.body} castShadow receiveShadow raycast={noRay} />
      <group ref={nozzles} position={[FILL, 0, 0]}>
        {heads.map(x => <mesh key={x} position={[x, 1.75, 0]} material={m.steelLight} raycast={noRay}><cylinderGeometry args={[0.04, 0.04, 0.5, 8]} /></mesh>)}
      </group>
      <mesh geometry={capper} position={[CAP, 0, 0]} material={m.body} castShadow receiveShadow raycast={noRay} />
      <mesh ref={head} geometry={chucks} position={[CAP, 1.58, 0]} material={m.steelLight} raycast={noRay} />
      <instancedMesh ref={bottles} args={[bottleGeo, m.light, N]} castShadow frustumCulled={false} raycast={noRay} />
      <instancedMesh ref={caps} args={[capGeo, m.wire, N]} frustumCulled={false} raycast={noRay} />
    </group>
  );
}
