// The ten machines whose outputs replay other people's open-source PLC programs, recorded on OpenPLC on a QNX 8.0
// virtual machine (floor/recordings/third-party/). Each output switches what it names. The motion between switches
// (belt travel, door travel, the lift car) is drawn here, as the floor view does.
import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { box, cyl, merged, damp } from './geo.js';
import { mats, setBase, C } from './mats.js';
import { world, out, int16 } from './world.js';
import { beltFrame, beltTexture, noRay, cover, POCKET } from './parts.jsx';
import { motor, packagingMotion, sortingMotion, EXIT_Z, PIVOT, BLADE } from './belt-motion.js';

// The tools and all belt sections read one sample per frame.
function sample(motion) {
  let t, state;
  return () => {
    if (t !== world.t) { t = world.t; state = motion.at(t); }
    return state;
  };
}
const tmp = new THREE.Object3D();
// A lamp that follows one output
function useLamp(m, key, on, colour) {
  const mat = useMemo(() => m.custom(key, C.lampOff, 'lamp'), [m, key]);
  const last = useRef(null);
  useFrame(() => { const v = !!on(); if (v !== last.current) { last.current = v; setBase(mat, v ? colour : C.lampOff); } });
  return mat;
}
function Lamp({ mat, position, r = 0.1 }) {
  return <mesh position={position} material={mat} raycast={noRay}><cylinderGeometry args={[r, r, 0.08, 12]} /></mesh>;
}
// The infeed and receiver cover only the outer ends of a line. Adjacent belts
// hand off full-size cases at their shared boundary.
function OutputBelt({ m, len, travel, position, loads, feed, receive }) {
  const width = 0.6, h = 0.75;
  const frame = useMemo(() => merged([beltFrame(len, width, h),
    ...(feed ? cover(0, h, width, -1) : []), ...(receive ? cover(len, h, width, 1) : [])]), [len, feed, receive]);
  const tex = useMemo(() => beltTexture(len), [len]);
  const mat = useMemo(() => m.custom(`belt${len}${position}`, '#ffffff', 'std', { map: tex, roughness: 0.9 }), [m, tex, len, position]);
  const geo = useMemo(() => new THREE.BoxGeometry(0.36, 0.26, 0.32), []);
  const inst = useRef();
  useFrame(() => {
    const s = travel(world.t);
    tex.offset.x = -(s * tex.repeat.x / len) % 1;
    const mesh = inst.current;
    let n = 0;
    const add = (x, z) => {
      tmp.position.set(x - position[0], h + 0.132, z - position[2]);
      tmp.updateMatrix(); mesh.setMatrixAt(n++, tmp.matrix);
    };
    if (loads) loads(add);
    else {
      const gap = len / 3;
      for (let x = (s % gap) - gap; x <= len + POCKET; x += gap) if (x >= -POCKET) add(x + position[0], position[2]);
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={position}>
      <mesh geometry={frame} material={m.steel} castShadow receiveShadow raycast={noRay} />
      <mesh position={[len / 2, h + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat} raycast={noRay}><planeGeometry args={[len, width]} /></mesh>
      <instancedMesh ref={inst} args={[geo, m.box, 6]} castShadow frustumCulled={false} raycast={noRay} />
    </group>
  );
}
const panel = (x, y, z, w = 0.5, h = 0.7) => box(w, h, 0.25, x, y, z);

// Box packaging: infeed belt (Motor_1), filling head (Filling_Process), pusher (Linear_actuator), exit belt (Motor_2), LED
export function Packaging({ position }) {
  const m = mats('packaging'), P = 'packaging';
  const head = useLamp(m, 'fill', () => out(P, 'Filling_Process'), C.blue), led = useLamp(m, 'led', () => out(P, 'LED'), C.green);
  const push = useRef(), motion = useMemo(() => packagingMotion(world.programs[P]), []);
  const frame = useMemo(() => merged([
    ...[-0.5, 0.5].flatMap(x => [-0.5, 1.15].map(z => box(0.08, 2.0, 0.08, x, 1.0, z))),
    box(1.1, 0.25, 1.75, 0, 2.0, 0.325), panel(1.4, 1.0, 1.2),
    ...Array.from({ length: 7 }, (_, i) => cyl(0.05, 0.7, -0.35 + i * 0.1, 0.702, 0.06, 12, 'z')),
  ]), []);
  const current = useMemo(() => sample(motion), [motion]);
  const loads = exit => add => {
    for (const { x, z } of current().boxes) {
      if ((z >= EXIT_Z) === exit && x >= -2.6 - POCKET && x <= 2.8 + POCKET) add(x, z);
    }
  };
  useFrame(() => { push.current.position.z = current().ram; });
  return (
    <group position={position}>
      <OutputBelt m={m} len={2.2} travel={motion.feed} position={[-2.6, 0, 0]} loads={loads(false)} feed />
      <OutputBelt m={m} len={3.05} travel={motion.exit} position={[-0.25, 0, EXIT_Z]} loads={loads(true)} receive />
      <mesh geometry={frame} material={m.body} castShadow receiveShadow raycast={noRay} />
      <mesh position={[0, 1.75, 0]} material={head} raycast={noRay}><cylinderGeometry args={[0.1, 0.06, 0.4, 12]} /></mesh>
      <mesh ref={push} position={[0, 0.95, -0.55]} material={m.yellow} raycast={noRay}><boxGeometry args={[0.4, 0.2, 0.06]} /></mesh>
      <Lamp mat={led} position={[1.4, 1.5, 1.33]} />
    </group>
  );
}
// Inspection station: a camera arch over a short bench, a pass lamp and a fail lamp
export function Inspection({ position }) {
  const m = mats('inspection'), P = 'inspection';
  const pass = useLamp(m, 'pass', () => out(P, 'green_out'), C.green), fail = useLamp(m, 'fail', () => out(P, 'red_out'), C.yellow);
  const g = useMemo(() => merged([box(2.2, 0.08, 0.9, 0, 0.8, 0), box(0.08, 0.8, 0.8, -1.0, 0.4, 0), box(0.08, 0.8, 0.8, 1.0, 0.4, 0), box(0.08, 1.1, 0.08, -0.4, 1.35, 0), box(0.08, 1.1, 0.08, 0.4, 1.35, 0), box(0.9, 0.1, 0.3, 0, 1.9, 0), box(0.2, 0.2, 0.24, 0, 1.75, 0)]), []);
  return (
    <group position={position}>
      <mesh geometry={g} material={m.body} castShadow receiveShadow raycast={noRay} />
      <mesh position={[0, 0.98, 0]} material={m.box} castShadow raycast={noRay}><boxGeometry args={[0.36, 0.28, 0.3]} /></mesh>
      <Lamp mat={pass} position={[-0.2, 2.0, 0]} /><Lamp mat={fail} position={[0.2, 2.0, 0]} />
    </group>
  );
}
// Sorting conveyor: three belts in a row, a reject paddle and a fault lamp
export function Sorting({ position }) {
  const m = mats('sorting'), P = 'sorting';
  const fault = useLamp(m, 'fault', () => out(P, 'FAULT_LAMP'), C.yellow);
  const paddle = useRef(), motion = useMemo(() => sortingMotion(world.programs[P]), []);
  const drives = useMemo(() => [motion.travel, motor(world.programs[P], 'CONV_MOTOR_2'), motor(world.programs[P], 'CONV_MOTOR_3')], [motion]);
  const bin = useMemo(() => merged([box(1.4, 0.5, 0.8, 1.2, 0.42, -1.06),
    ...cover(0, 0.75, 1.4, 1).map(g => g.rotateY(Math.PI / 2).translate(1.2, 0, -0.66)),
    box(1.4, 0.08, 0.36, 1.2, 0.71, -0.48)]), []);
  const current = useMemo(() => sample(motion), [motion]);
  const loads = i => add => {
    for (const { x, z } of current().boxes) {
      if (x < -3.3 - POCKET || x > 3.3 + POCKET || z < -0.66 - POCKET) continue;
      if ((x < -1.125 ? 0 : x < 1.125 ? 1 : 2) === i) add(x, z);
    }
  };
  useFrame(() => { paddle.current.rotation.y = current().angle; });
  return (
    <group position={position}>
      {drives.map((travel, i) => <OutputBelt key={i} m={m} len={2.1} travel={travel} position={[-3.3 + i * 2.25, 0, 0]} loads={loads(i)} feed={i === 0} receive={i === 2} />)}
      <group ref={paddle} position={[PIVOT[0], 0.95, PIVOT[1]]}><mesh position={[BLADE / 2, 0, 0]} material={m.yellow} raycast={noRay}><boxGeometry args={[BLADE, 0.16, 0.05]} /></mesh></group>
      <mesh geometry={bin} material={m.steel} raycast={noRay} />
      <mesh position={[3.2, 0.8, 0.6]} material={m.body} raycast={noRay}><boxGeometry args={[0.4, 1.6, 0.3]} /></mesh>
      <Lamp mat={fault} position={[3.2, 1.65, 0.6]} />
    </group>
  );
}
// Belt with start warning: the belt (Motor), a run lamp, and a beacon that turns while the warning sounds
export function WarnBelt({ position }) {
  const m = mats('conveyor'), P = 'conveyor';
  const run = useLamp(m, 'run', () => out(P, 'Run_Lamp'), C.green), horn = useLamp(m, 'horn', () => out(P, 'Warning_Horn'), C.yellow);
  const spin = useRef(), travel = useMemo(() => motor(world.programs[P], 'Motor'), []);
  useFrame(() => { if (spin.current && out(P, 'Warning_Horn')) spin.current.rotation.y += world.dt * 8; });
  return (
    <group position={position}>
      <OutputBelt m={m} len={4.0} travel={travel} feed receive position={[-2.0, 0, 0]} />
      <mesh position={[1.9, 0.9, 0.6]} material={m.body} raycast={noRay}><boxGeometry args={[0.35, 1.8, 0.3]} /></mesh>
      <Lamp mat={run} position={[1.9, 1.2, 0.77]} />
      <group ref={spin} position={[1.9, 1.95, 0.6]}><mesh material={horn} raycast={noRay}><cylinderGeometry args={[0.1, 0.12, 0.22, 12]} /></mesh><mesh position={[0.08, 0, 0]} material={m.dark} raycast={noRay}><boxGeometry args={[0.04, 0.2, 0.18]} /></mesh></group>
    </group>
  );
}
// Pump pair: two motors on a skid, their couplings turn while each output is on
export function PumpPair({ position }) {
  const m = mats('startup'), P = 'startup';
  const l1 = useLamp(m, 'l1', () => out(P, 'Motor_1'), C.green), l2 = useLamp(m, 'l2', () => out(P, 'Motor_2'), C.green);
  const c1 = useRef(), c2 = useRef(), v = useRef([0, 0]);
  const skid = useMemo(() => merged([box(3.2, 0.15, 2.0, 0, 0.075, 0), ...[-0.5, 0.5].flatMap(z => [cyl(0.25, 0.8, -0.6, 0.45, z, 16, 'x'), box(0.5, 0.5, 0.5, 0.6, 0.4, z), cyl(0.07, 1.6, 1.4, 0.4, z, 8, 'x')])]), []);
  useFrame(() => {
    v.current[0] = damp(v.current[0], out(P, 'Motor_1') ? 12 : 0, 2, world.dt); v.current[1] = damp(v.current[1], out(P, 'Motor_2') ? 12 : 0, 2, world.dt);
    if (c1.current) c1.current.rotation.x += v.current[0] * world.dt; if (c2.current) c2.current.rotation.x += v.current[1] * world.dt;
  });
  return (
    <group position={position}>
      <mesh geometry={skid} material={m.steel} castShadow receiveShadow raycast={noRay} />
      <mesh ref={c1} position={[0.05, 0.45, -0.5]} rotation={[0, 0, Math.PI / 2]} material={m.yellow} raycast={noRay}><cylinderGeometry args={[0.14, 0.14, 0.2, 6]} /></mesh>
      <mesh ref={c2} position={[0.05, 0.45, 0.5]} rotation={[0, 0, Math.PI / 2]} material={m.yellow} raycast={noRay}><cylinderGeometry args={[0.14, 0.14, 0.2, 6]} /></mesh>
      <Lamp mat={l1} position={[-1.4, 0.3, -0.5]} /><Lamp mat={l2} position={[-1.4, 0.3, 0.5]} />
    </group>
  );
}
// Tank: a sight glass shows the recorded level on a 0 to 200 scale (the program switches at 100 and 150). Its test ends on
// out-of-range values, 32767 and -5, which read as full and empty, as the card's number says.
export function Tank({ position }) {
  const m = mats('tank'), P = 'tank';
  const pump = useLamp(m, 'pump', () => out(P, 'pump_out'), C.green);
  const level = useRef();
  const g = useMemo(() => merged([cyl(1.1, 3.4, 0, 2.1, 0, 28), cyl(0.9, 0.2, 0, 3.9, 0, 24), ...[0, 1, 2, 3].map(i => box(0.1, 0.5, 0.1, Math.cos(i * 1.57 + 0.78) * 0.9, 0.25, Math.sin(i * 1.57 + 0.78) * 0.9))]), []);
  useFrame(() => { const raw = int16(out(P, 'level_hmi')), k = Math.min(1, Math.max(0, raw / 200)); if (level.current) { level.current.scale.y = Math.max(0.01, k); level.current.position.y = 0.6 + 1.5 * k; } });
  return (
    <group position={position}>
      <mesh geometry={g} material={m.body} castShadow receiveShadow raycast={noRay} />
      <mesh position={[0, 2.1, 1.11]} material={m.dark} raycast={noRay}><boxGeometry args={[0.22, 3.0, 0.02]} /></mesh>
      <mesh ref={level} position={[0, 1.0, 1.125]} material={m.blue} raycast={noRay}><boxGeometry args={[0.16, 3.0, 0.02]} /></mesh>
      <Lamp mat={pump} position={[0.9, 1.0, 0.75]} />
    </group>
  );
}
// Centrifuge: an enclosed drum and its status lamp
export function Centrifuge({ position }) {
  const m = mats('centrifuge'), P = 'centrifuge';
  const lamp = useLamp(m, 'status', () => out(P, 'bCentrifugeStatus'), C.green);
  const lid = useRef();
  const g = useMemo(() => merged([cyl(0.9, 1.0, 0, 0.5, 0, 28), box(2.0, 0.1, 2.0, 0, 0.05, 0), box(0.4, 1.2, 0.3, 1.05, 0.6, 0.6)]), []);
  useFrame(() => { if (lid.current && out(P, 'bCentrifugeStatus')) lid.current.rotation.y += world.dt * 5; });
  return (
    <group position={position}>
      <mesh geometry={g} material={m.body} castShadow receiveShadow raycast={noRay} />
      <mesh ref={lid} position={[0, 1.05, 0]} material={m.steelLight} raycast={noRay}><cylinderGeometry args={[0.8, 0.85, 0.12, 6]} /></mesh>
      <Lamp mat={lamp} position={[1.05, 1.25, 0.76]} />
    </group>
  );
}
// Roll-up door in the back wall: the motor outputs move the curtain, three lamps say open, shut or partly open
export function RollupDoor({ position }) {
  const m = mats('garage'), P = 'garage';
  const open = useLamp(m, 'open', () => out(P, 'open_lamp'), C.green), shut = useLamp(m, 'shut', () => out(P, 'shut_lamp'), C.blue), ajar = useLamp(m, 'ajar', () => out(P, 'ajar_lamp'), C.yellow);
  const curtain = useRef(), pos = useRef(0.2);
  const g = useMemo(() => merged([box(0.3, 4.6, 0.4, -2.65, 2.3, 0), box(0.3, 4.6, 0.4, 2.65, 2.3, 0), box(5.6, 0.6, 0.6, 0, 4.7, 0), panel(3.3, 1.5, 0.2, 0.4, 0.9)]), []);
  useFrame(() => {
    const up = out(P, 'motor_up'), down = out(P, 'motor_down');
    pos.current = Math.min(1, Math.max(0, pos.current + (up ? 0.25 : down ? -0.25 : 0) * world.dt));
    if (curtain.current) { const h = 4.4 * (1 - pos.current) + 0.05; curtain.current.scale.y = h; curtain.current.position.y = 4.45 - h / 2; }
  });
  return (
    <group position={position}>
      <mesh geometry={g} material={m.steel} castShadow raycast={noRay} />
      <mesh ref={curtain} position={[0, 2.2, 0.05]} material={m.steelLight} castShadow raycast={noRay}><boxGeometry args={[5.0, 1, 0.08]} /></mesh>
      <Lamp mat={open} position={[3.3, 1.8, 0.35]} /><Lamp mat={ajar} position={[3.3, 1.55, 0.35]} /><Lamp mat={shut} position={[3.3, 1.3, 0.35]} />
    </group>
  );
}
// Crossing light at the rack aisle: four lamps, one per output (stop, wait, go, walk)
export function CrossingLight({ position }) {
  const m = mats('semaforo'), P = 'semaforo';
  const l = [useLamp(m, 'h1', () => out(P, 'H1'), C.red), useLamp(m, 'h2', () => out(P, 'H2'), C.yellow), useLamp(m, 'h3', () => out(P, 'H3'), C.green), useLamp(m, 'h4', () => out(P, 'H4'), C.ink)];
  return (
    <group position={position}>
      <mesh position={[0, 1.4, 0]} material={m.dark} castShadow raycast={noRay}><cylinderGeometry args={[0.06, 0.08, 2.8, 10]} /></mesh>
      <mesh position={[0, 2.6, 0.1]} material={m.dark} raycast={noRay}><boxGeometry args={[0.36, 1.1, 0.22]} /></mesh>
      {l.map((mat, i) => <mesh key={i} position={[0, 3.0 - i * 0.26, 0.22]} rotation={[Math.PI / 2, 0, 0]} material={mat} raycast={noRay}><cylinderGeometry args={[0.1, 0.1, 0.03, 14]} /></mesh>)}
    </group>
  );
}
// Goods lift: a shaft with three landings, the car goes to the recorded floor, call lamps on each landing
export function GoodsLift({ position }) {
  const m = mats('elevator'), P = 'elevator';
  const car = useRef(), y = useRef(0);
  const calls = [1, 2, 3].map(f => useLamp(m, `c${f}`, () => out(P, `CALL_FLOOR_${f}`), C.yellow)); // eslint-disable-line react-hooks/rules-of-hooks
  const moving = useLamp(m, 'moving', () => out(P, 'PUB_ELEVATOR_MOVING'), C.green);
  const g = useMemo(() => {
    const p = [];
    for (const [x, z] of [[-1.5, -1.2], [1.5, -1.2], [-1.5, 1.2], [1.5, 1.2]]) p.push(box(0.12, 6.4, 0.12, x, 3.2, z));
    for (const yy of [0, 2.2, 4.4]) p.push(box(3.1, 0.08, 0.08, 0, yy + 0.1, 1.2), box(3.1, 0.08, 0.08, 0, yy + 0.1, -1.2));
    p.push(box(3.2, 0.12, 2.6, 0, 6.4, 0));
    return merged(p);
  }, []);
  const deck = useMemo(() => merged([box(3.0, 0.1, 1.2, -3.2, 2.2, 0), box(3.0, 0.1, 1.2, -3.2, 4.4, 0), box(0.06, 1.0, 1.2, -1.7, 2.75, 0)]), []);
  useFrame(() => {
    const f = out(P, 'PUB_CURRENT_FLOOR') || 1, target = (Math.min(3, Math.max(1, f)) - 1) * 2.2;
    y.current = damp(y.current, target, 2.2, world.dt || 1);
    if (car.current) car.current.position.y = y.current + 0.1;
  });
  return (
    <group position={position}>
      <mesh geometry={g} material={m.steel} castShadow raycast={noRay} />
      <mesh geometry={deck} material={m.steelLight} receiveShadow raycast={noRay} />
      <group ref={car}>
        <mesh position={[0, 0.05, 0]} material={m.yellow} castShadow raycast={noRay}><boxGeometry args={[2.6, 0.1, 2.0]} /></mesh>
        <mesh position={[0, 0.3, 0]} material={m.box} castShadow raycast={noRay}><boxGeometry args={[1.0, 0.4, 0.8]} /></mesh>
      </group>
      {calls.map((mat, i) => <Lamp key={i} mat={mat} position={[1.65, 1.2 + i * 2.2, 1.25]} r={0.06} />)}
      <Lamp mat={moving} position={[-1.65, 6.6, 1.25]} />
    </group>
  );
}
