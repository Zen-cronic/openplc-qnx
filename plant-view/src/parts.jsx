// Reusable plant parts: belts with moving boxes, stack lights, cabinets, rails. Built from boxes and cylinders.
import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { box, cyl, merged, damp } from './geo.js';
import { mats, setBase, C } from './mats.js';
import { world } from './world.js';

const noRay = () => null;
let beltCount = 0;
const tmp = new THREE.Object3D();

// Belt surface: a striped texture whose offset follows the travelled distance
const beltImage = (() => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 64; c.height = 8;
  const g = c.getContext('2d'); g.fillStyle = C.belt; g.fillRect(0, 0, 64, 8); g.fillStyle = C.beltLine; g.fillRect(28, 0, 5, 8);
  return c;
})();
export function beltTexture(length) {
  const t = new THREE.CanvasTexture(beltImage);
  t.wrapS = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(length / 0.5)), 1); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Short enclosed feeds and receivers hide the end of a run. Merge them into the
// existing frame so a full-size load can travel out of sight before its slot is reused.
export const POCKET = 0.55;
export function cover(x, h, width, dir, height = 0.36) {
  const depth = POCKET + 0.25, mid = x + dir * depth / 2;
  return [box(depth, 0.04, width, mid, h + height, 0), box(depth, 0.08, width, mid, h - 0.04, 0),
    box(0.04, height, width, x + dir * depth, h + height / 2, 0),
    ...[-1, 1].map(side => box(depth, height, 0.04, mid, h + height / 2, side * (width - 0.04) / 2))];
}

// A straight belt conveyor along +x, from x=0 to x=length, top at height h. Frame, legs and rollers are one mesh.
export function beltFrame(length, width, h, legEvery = 1.6) {
  const parts = [box(length, 0.12, 0.06, length / 2, h - 0.06, width / 2 + 0.03), box(length, 0.12, 0.06, length / 2, h - 0.06, -width / 2 - 0.03)];
  const n = Math.max(2, Math.ceil(length / legEvery) + 1);
  for (let i = 0; i < n; i++) {
    const x = Math.min(length - 0.05, 0.05 + i * (length - 0.1) / (n - 1));
    parts.push(box(0.06, h - 0.12, 0.06, x, (h - 0.12) / 2, width / 2), box(0.06, h - 0.12, 0.06, x, (h - 0.12) / 2, -width / 2), box(0.05, 0.05, width, x, 0.25, 0));
  }
  parts.push(cyl(0.07, width, 0, h - 0.07, 0, 12, 'z'), cyl(0.07, width, length, h - 0.07, 0, 12, 'z'));
  return merged(parts);
}

// speed: () => m/s target. The belt eases toward it, so starts and stops take a moment, like a motor.
export function Belt({ id, length, width = 0.8, h = 0.8, speed, boxes = 0, gap = 1.6, boxSize = [0.45, 0.32, 0.4], position, rotation, onTravel }) {
  const m = mats(id);
  const frame = useMemo(() => beltFrame(length, width, h), [length, width, h]);
  const tex = useMemo(() => beltTexture(length), [length]);
  const surface = useMemo(() => m.custom(`belt-${++beltCount}`, '#ffffff', 'std', { map: tex, roughness: 0.9 }), [tex, m]);
  const inst = useRef(), state = useRef({ v: 0, s: Math.random() * gap });
  const boxGeo = useMemo(() => new THREE.BoxGeometry(...boxSize), [boxSize]);
  useFrame(() => {
    const st = state.current, dt = world.dt;
    st.v = damp(st.v, speed(), 3.2, dt);
    st.s += st.v * dt;
    tex.offset.x = -(st.s / 0.5) % 1;
    onTravel?.(st.s, st.v);
    const mesh = inst.current;
    if (!mesh) return;
    for (let i = 0; i < boxes; i++) {
      const x = ((st.s + i * gap) % (boxes * gap));
      const k = Math.min(1, x / 0.35, (length - x) / 0.35);
      tmp.position.set(x, h + boxSize[1] / 2, 0);
      tmp.scale.setScalar(x > length ? 0.0001 : Math.max(0.0001, Math.min(1, k)));
      tmp.updateMatrix(); mesh.setMatrixAt(i, tmp.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={position} rotation={rotation}>
      <mesh geometry={frame} material={m.steel} castShadow receiveShadow raycast={noRay} />
      <mesh position={[length / 2, h + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} material={surface} receiveShadow raycast={noRay}>
        <planeGeometry args={[length, width]} />
      </mesh>
      {boxes > 0 && <instancedMesh ref={inst} args={[boxGeo, m.box, boxes]} castShadow raycast={noRay} frustumCulled={false} />}
    </group>
  );
}

// A three-lamp stack light. state(): 'green' | 'yellow' | 'red' | 'off', read every frame
export function StackLight({ id, position, state, scale = 1 }) {
  const m = mats(id);
  const lamps = useMemo(() => ['lampRed', 'lampYellow', 'lampGreen'].map(k => { const x = m.custom(`${k}-${position.join()}`, C.lampOff, 'lamp'); return x; }), [m, position]);
  const on = { red: 0, yellow: 1, green: 2 };
  const colours = [C.red, C.yellow, C.green];
  const last = useRef('');
  useFrame(() => {
    const s = state();
    if (s === last.current) return;
    last.current = s;
    lamps.forEach((x, i) => setBase(x, on[s] === i ? colours[i] : C.lampOff));
  });
  return (
    <group position={position} scale={scale}>
      <mesh geometry={STACK_POLE} material={m.dark} raycast={noRay} />
      {lamps.map((x, i) => <mesh key={i} geometry={STACK_LAMP} material={x} position={[0, 0.62 - i * 0.13, 0]} raycast={noRay} />)}
    </group>
  );
}
const STACK_POLE = merged([cyl(0.025, 0.4, 0, 0.2, 0, 8), cyl(0.06, 0.04, 0, 0.42, 0, 12)]);
const STACK_LAMP = cyl(0.055, 0.12, 0, 0, 0, 12);

// An invisible box that takes the clicks for a machine
export function Hit({ id, size, position = [0, size[1] / 2, 0], onPick }) {
  return (
    <mesh position={position} visible={false} userData={{ machine: id }}
      onClick={e => { e.stopPropagation(); onPick?.(id); }}
      onPointerOver={e => { e.stopPropagation(); world.hover = id; document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { if (world.hover === id) world.hover = null; document.body.style.cursor = ''; }}>
      <boxGeometry args={size} />
    </mesh>
  );
}
export { noRay };
