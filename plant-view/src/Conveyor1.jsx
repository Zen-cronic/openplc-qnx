// Conveyor 1, drawn from its recorded run at 9.5 times real size. Belt travel, boxes, the gate paddle and the motor
// come from the recording only. When the runtime is terminated the motor stops, the gate closes and everything on
// this belt holds, until the recorded Start. The plant around it keeps moving: those are other machines.
import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { box, cyl, merged, ease } from './geo.js';
import { mats, setBase, C } from './mats.js';
import { world } from './world.js';
import { beltTexture, noRay } from './parts.jsx';

const K = 0.0095;                      // metres on the floor per recorded millimetre
const IN = -100, END = 530, W = 100;   // infeed start, belt end and belt width, mm (CONTRACT.md geometry)
const GATE = 300, PIVOT = 258, H = 0.9, BOX = 40;
const X0 = -(IN + END) / 2 * K;        // so the belt is centred on the machine's origin
const x = mm => X0 + mm * K;
const POOL = 12, SPOTS = [[0.25, -0.9], [0.62, -0.95], [0.25, -1.25], [0.62, -1.3]];

export function Conveyor1({ position }) {
  const m = mats('line');
  const len = (END - IN) * K, wid = W * K, bx = BOX * K;
  const g = useMemo(() => {
    const frame = [box(len, 0.14, 0.05, x(IN) + len / 2, H - 0.07, wid / 2 + 0.03), box(len, 0.14, 0.05, x(IN) + len / 2, H - 0.07, -wid / 2 - 0.03)];
    for (const mm of [IN + 20, 120, 330, END - 20]) frame.push(box(0.07, H - 0.14, 0.07, x(mm), (H - 0.14) / 2, wid / 2), box(0.07, H - 0.14, 0.07, x(mm), (H - 0.14) / 2, -wid / 2), box(0.06, 0.06, wid, x(mm), 0.3, 0));
    frame.push(cyl(0.08, wid, x(IN), H - 0.08, 0, 14, 'z'), cyl(0.08, wid, x(END), H - 0.08, 0, 14, 'z'));
    // Arrival beam posts at 0 mm, the gate's post at the pivot, the chute on the gate side, the end tray
    const posts = [box(0.06, 0.5, 0.06, x(0), H + 0.2, wid / 2 + 0.12), box(0.06, 0.5, 0.06, x(0), H + 0.2, -wid / 2 - 0.12), box(0.08, 0.4, 0.08, x(PIVOT), H + 0.1, -wid / 2 - 0.1)];
    const chute = [box(0.9, 0.04, 0.75, x(GATE) + 0.2, H - 0.32, -wid / 2 - 0.55), box(0.9, 0.18, 0.04, x(GATE) + 0.2, H - 0.24, -wid / 2 - 0.94), box(0.04, 0.18, 0.75, x(GATE) - 0.25, H - 0.24, -wid / 2 - 0.55), box(0.04, 0.18, 0.75, x(GATE) + 0.65, H - 0.24, -wid / 2 - 0.55)];
    for (const dx of [-0.2, 0.6]) chute.push(box(0.05, H - 0.34, 0.05, x(GATE) + dx, (H - 0.34) / 2, -wid / 2 - 0.85));
    const tray = [box(0.6, 0.04, 0.8, x(END) + 0.42, 0.35, 0), box(0.04, 0.16, 0.8, x(END) + 0.72, 0.42, 0)];
    for (const dz of [-0.35, 0.35]) tray.push(box(0.05, 0.33, 0.05, x(END) + 0.42, 0.17, dz));
    const motor = [cyl(0.13, 0.32, x(IN) + 0.05, H - 0.1, wid / 2 + 0.24, 16, 'z'), box(0.24, 0.22, 0.2, x(IN) + 0.05, H - 0.1, wid / 2 + 0.5)];
    return { frame: merged([...frame, ...posts]), chute: merged([...chute, ...tray]), motor: merged(motor), beam: box(0.02, 0.02, wid + 0.22, x(0), H + 0.12, 0) };
  }, [len, wid]);
  const tex = useMemo(() => beltTexture(len), [len]);
  const surface = useMemo(() => m.custom('beltTex', '#ffffff', 'std', { map: tex, roughness: 0.85 }), [m, tex]);
  const paddle = useRef(), lamp = useMemo(() => m.custom('motorLamp', C.lampOff, 'lamp'), [m]);
  const tower = useMemo(() => [C.red, C.blue, C.green].map((c, i) => m.custom(`tower${i}`, C.lampOff, 'lamp')), [m]);
  const inst = useRef(), boxes = useRef(new Map()), lastLevel = useRef('');
  const boxGeo = useMemo(() => new THREE.BoxGeometry(bx * 1.0, bx * 0.8, bx * 1.0), [bx]);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const angle = useRef(0);

  useFrame(() => {
    const v = world.c1;
    if (!v) return;
    const [, beltA, running, gateOpen] = v.frame, beltB = v.next[1];
    const belt = beltA + Math.max(0, beltB - beltA) * v.f;
    tex.offset.x = -((belt * K) / 0.5) % 1;
    // Gate: swings in about 0.2 s, as the recording's own open and close come about 0.2 s apart
    const target = gateOpen ? THREE.MathUtils.degToRad(48) : 0;
    angle.current += (target - angle.current) * (world.dt ? 1 - Math.exp(-world.dt * 22) : 1);
    if (paddle.current) paddle.current.rotation.y = -angle.current;
    const level = v.words.level;
    if (level + running !== lastLevel.current) {
      lastLevel.current = level + running;
      setBase(lamp, running ? C.green : C.lampOff);
      setBase(tower[0], level === 'alarm' ? C.red : C.lampOff);
      setBase(tower[1], level === 'info' ? C.blue : C.lampOff);
      setBase(tower[2], level === 'none' && running ? C.green : C.lampOff);
    }
    // Boxes: on the belt at their recorded position, or off it into the chute (pushed by the gate) or the end tray
    const seen = new Set(), nextBoxes = new Map(v.next[5].map(b => [b[0], b]));
    for (const b of v.frame[5]) {
      const [id, pos, lane] = b; seen.add(id);
      let st = boxes.current.get(id);
      if (!st) { st = { lane, age: lane ? 9 : 0, spot: SPOTS[id % SPOTS.length], from: pos }; boxes.current.set(id, st); }
      if (lane !== st.lane) { st.lane = lane; st.age = 0; st.from = pos; }
      st.age += world.dt;
      const nb = nextBoxes.get(id), p = lane === 0 && nb && nb[2] === 0 ? pos + (nb[1] - pos) * v.f : pos;
      st.pos = p;
    }
    for (const id of boxes.current.keys()) if (!seen.has(id)) boxes.current.delete(id);
    const mesh = inst.current;
    if (!mesh) return;
    let i = 0;
    for (const [id, st] of boxes.current) {
      if (i >= POOL) break;
      if (st.lane === 0) {
        if (st.pos > END + BOX) { tmp.position.set(x(END) + 0.35 + (id % 3) * 0.1, 0.37 + bx * 0.4, ((id % 2) - 0.5) * 0.3); }
        else tmp.position.set(x(st.pos - BOX / 2), H + bx * 0.4, 0);
        tmp.rotation.set(0, 0, 0);
      } else {
        // Pushed off by the paddle toward the chute, then slides to its place
        const k = ease(Math.min(1, st.age / 0.55));
        const sx = x(st.from - BOX / 2), sz = 0, ex = x(GATE) + st.spot[0] - 0.15, ez = -wid / 2 + st.spot[1] * 0.6;
        tmp.position.set(sx + (ex - sx) * k, H + bx * 0.4 - (0.32) * k, sz + (ez - sz) * k);
        tmp.rotation.set(0, 0.4 * k, 0);
      }
      tmp.scale.setScalar(1); tmp.updateMatrix(); mesh.setMatrixAt(i++, tmp.matrix);
    }
    mesh.count = i;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group position={position}>
      <mesh geometry={g.frame} material={m.steelLight} castShadow receiveShadow raycast={noRay} />
      <mesh geometry={g.chute} material={m.steel} castShadow receiveShadow raycast={noRay} />
      <mesh geometry={g.motor} material={m.body} castShadow raycast={noRay} />
      <mesh geometry={g.beam} material={m.lampBlue} raycast={noRay} />
      <mesh position={[x(IN) + len / 2, H + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} material={surface} receiveShadow raycast={noRay}>
        <planeGeometry args={[len, wid]} />
      </mesh>
      <mesh position={[x(IN) + 0.05, H + 0.1, wid / 2 + 0.5]} material={lamp} raycast={noRay}><sphereGeometry args={[0.05, 12, 8]} /></mesh>
      <group ref={paddle} position={[x(PIVOT), H + 0.13, -wid / 2 + 7 * K]}>
        <mesh material={m.dark} raycast={noRay}><cylinderGeometry args={[0.05, 0.05, 0.3, 12]} /></mesh>
        <mesh position={[0.42, 0, 0]} material={m.yellow} castShadow raycast={noRay}><boxGeometry args={[0.84, 0.22, 0.05]} /></mesh>
      </group>
      {/* The stack light, large enough to read from the whole floor: red outputs off, blue waiting for Start, green running */}
      <group position={[x(END) - 0.1, 0, wid / 2 + 0.45]}>
        <mesh position={[0, 0.85, 0]} material={m.dark} raycast={noRay}><cylinderGeometry args={[0.04, 0.04, 1.7, 8]} /></mesh>
        {tower.map((t, i) => <mesh key={i} position={[0, 2.05 - i * 0.24, 0]} material={t} raycast={noRay}><cylinderGeometry args={[0.13, 0.13, 0.22, 18]} /></mesh>)}
      </group>
      <instancedMesh ref={inst} args={[boxGeo, m.box, POOL]} castShadow frustumCulled={false} raycast={noRay} />
    </group>
  );
}
