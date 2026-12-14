// The controller cabinet and the four record stations in front of Conveyor 1. Their faces are drawn pictures of what
// each record holds, with no numbers on them: the numbers live in the cards, copied from the evidence files.
import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { box, cyl, merged } from './geo.js';
import { mats, setBase, C } from './mats.js';
import { world } from './world.js';
import { noRay } from './parts.jsx';

function face(draw, w = 256, h = 192) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = C.dark; g.fillRect(0, 0, w, h); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const FACES = {
  // Operator screen: a grid of register cells, all answered
  modbus: g => { for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) { g.fillStyle = (r + c) % 5 ? C.rule : C.blue; g.fillRect(14 + c * 29, 16 + r * 28, 24, 22); } },
  // Permissions: 13 rows, each ticked
  access: g => { g.strokeStyle = C.green; g.lineWidth = 4; for (let r = 0; r < 13; r++) { const y = 10 + r * 13.5; g.fillStyle = C.rule; g.fillRect(52, y + 3, 180, 6); g.beginPath(); g.moveTo(20, y + 5); g.lineTo(26, y + 10); g.lineTo(36, y); g.stroke(); } },
  // Kernel trace: a busy trace that drops when the runtime is terminated, then a flat line
  trace: g => { g.fillStyle = C.light; g.fillRect(0, 0, 256, 192); g.strokeStyle = C.dark; g.lineWidth = 3; g.beginPath(); let y = 70; g.moveTo(8, y); for (let x = 8; x < 150; x += 6) { y = 70 + ((x * 37) % 23) - 11; g.lineTo(x, y); } g.lineTo(156, 150); g.lineTo(248, 150); g.stroke(); g.strokeStyle = C.red; g.lineWidth = 2; g.beginPath(); g.moveTo(152, 20); g.lineTo(152, 175); g.stroke(); },
  // Soak board: one mark per termination, 423 in 27 columns
  soak: g => { for (let i = 0; i < 423; i++) { g.fillStyle = C.green; g.fillRect(12 + (i % 27) * 8.6, 12 + Math.floor(i / 27) * 10.6, 6, 8); } },
};

export function Station({ id, position }) {
  const m = mats(id);
  const tex = useMemo(() => face(FACES[id]), [id]);
  const scr = useMemo(() => m.custom('face', '#ffffff', 'lamp', { map: tex }), [m, tex]);
  useMemo(() => { scr.map = tex; scr.needsUpdate = true; }, [scr, tex]);
  const frame = useMemo(() => {
    if (id === 'trace') return merged([box(0.9, 0.85, 0.6, 0, 0.425, 0), box(0.9, 0.08, 0.6, 0, 0.89, 0)]);
    return merged([box(0.08, 1.1, 0.08, -0.36, 0.55, 0), box(0.08, 1.1, 0.08, 0.36, 0.55, 0), box(0.8, 0.05, 0.4, 0, 0.03, 0), box(0.94, 0.72, 0.08, 0, 1.38, 0)]);
  }, [id]);
  const trace = id === 'trace';
  return (
    <group position={position}>
      <mesh geometry={frame} material={trace ? m.body : m.steel} castShadow receiveShadow raycast={noRay} />
      <mesh position={trace ? [0, 0.94, 0.05] : [0, 1.38, 0.045]} rotation={trace ? [-Math.PI / 2.6, 0, 0] : [0, 0, 0]} material={scr} raycast={noRay}>
        <planeGeometry args={trace ? [0.8, 0.5] : [0.84, 0.62]} />
      </mesh>
    </group>
  );
}

// The controller: a cabinet with the runtime's lamp, its cable up to the tray that runs to Conveyor 1
export function Controller({ position }) {
  const m = mats('controller');
  const g = useMemo(() => merged([box(1.0, 2.0, 0.6, 0, 1.0, 0), box(1.06, 0.1, 0.66, 0, 2.05, 0), box(1.06, 0.12, 0.66, 0, 0.06, 0)]), []);
  const door = useMemo(() => merged([box(0.46, 1.7, 0.02, -0.24, 1.05, 0.31), box(0.46, 1.7, 0.02, 0.24, 1.05, 0.31)]), []);
  const cable = useMemo(() => merged([box(0.08, 3.4, 0.08, 0.3, 3.75, -0.2)]), []);
  const lamp = useMemo(() => m.custom('runLamp', C.green, 'lamp'), [m]);
  const last = useRef('');
  useFrame(() => {
    const level = world.c1?.words.level ?? 'none';
    if (level === last.current) return; last.current = level;
    setBase(lamp, level === 'alarm' ? C.red : level === 'info' ? C.blue : C.green);
  });
  return (
    <group position={position}>
      <mesh geometry={g} material={m.body} castShadow receiveShadow raycast={noRay} />
      <mesh geometry={door} material={m.light} raycast={noRay} />
      <mesh geometry={cable} material={m.wire} raycast={noRay} />
      <mesh position={[-0.24, 1.6, 0.33]} material={m.screen} raycast={noRay}><boxGeometry args={[0.3, 0.2, 0.01]} /></mesh>
      <mesh position={[0.24, 1.6, 0.34]} material={lamp} raycast={noRay}><cylinderGeometry args={[0.05, 0.05, 0.03, 14]} /></mesh>
      <mesh position={[0.24, 1.6, 0.34]} rotation={[Math.PI / 2, 0, 0]} material={lamp} raycast={noRay}><cylinderGeometry args={[0.05, 0.05, 0.02, 14]} /></mesh>
      {/* A beacon on the roof in the same colour, so the runtime's state reads from the whole floor */}
      <mesh position={[-0.25, 2.25, 0]} material={m.dark} raycast={noRay}><cylinderGeometry args={[0.15, 0.15, 0.06, 18]} /></mesh>
      <mesh position={[-0.25, 2.4, 0]} material={lamp} raycast={noRay}><cylinderGeometry args={[0.13, 0.13, 0.24, 18]} /></mesh>
    </group>
  );
}
