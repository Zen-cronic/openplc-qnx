// The building: floor slab, painted aisles and hazard striping, columns with guards, back and side walls, the
// carrier's lane, and overhead cable trays. Static, so everything of one finish is merged into one mesh.
import * as THREE from 'three';
import { useMemo } from 'react';
import { box, cyl, merged } from './geo.js';
import { mats, C } from './mats.js';
import { PLANT, AISLES, COLUMNS, AGV_LOOP, MACHINES } from './layout.js';
import { noRay } from './parts.jsx';

// Yellow and black striping as one texture, for edges around transfers, the robot gate and the dock
function stripeTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = C.dark; g.fillRect(0, 0, 64, 64); g.fillStyle = C.yellow;
  for (let i = -64; i < 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - 64, 64); g.lineTo(i - 64, 64); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Strips of striping: [x, z, length, along 'x'|'z']
const STRIPES = [[-5.6, -2.4, 3.2, 'x'], [5.2, -3.0, 3.0, 'x'], [9.6, 4.9, 5.2, 'x'], [-17, -16.8, 7, 'x'], [22.4, -13.6, 4.4, 'x'], [0, 9.0, 7.2, 'x']];

export function Hall() {
  const m = mats('hall');
  const g = useMemo(() => {
    const { w, d } = PLANT, H = 7;
    // Aisle paint: dashed yellow edge lines
    const lines = [];
    for (const [x, z, aw, ad] of AISLES) {
      const along = aw > ad ? 'x' : 'z', len = Math.max(aw, ad), wid = Math.min(aw, ad);
      for (let s = -len / 2; s < len / 2; s += 1.2) for (const side of [-1, 1]) {
        lines.push(along === 'x' ? box(0.7, 0.01, 0.08, x + s + 0.35, 0.006, z + side * wid / 2) : box(0.08, 0.01, 0.7, x + side * wid / 2, 0.006, z + s + 0.35));
      }
    }
    // The carrier's lane: two solid lines
    const { x: lx, z: lz, zBack } = AGV_LOOP;
    for (const off of [-0.9, 0.9]) {
      lines.push(box(2 * lx, 0.01, 0.07, 0, 0.006, lz + off), box(2 * lx, 0.01, 0.07, 0, 0.006, zBack + off));
      lines.push(box(0.07, 0.01, lz - zBack, -lx + off, 0.006, (lz + zBack) / 2), box(0.07, 0.01, lz - zBack, lx + off, 0.006, (lz + zBack) / 2));
    }
    // Columns and their guards
    const cols = [], guards = [];
    for (const [x, z] of COLUMNS) { cols.push(box(0.45, H, 0.45, x, H / 2, z)); guards.push(box(0.62, 0.9, 0.62, x, 0.45, z)); }
    // Walls: back and the two sides, with a band of darker panel at the foot
    const walls = [box(w, H, 0.3, 0, H / 2, -d / 2), box(0.3, H, d, -w / 2, H / 2, 0), box(0.3, H, d, w / 2, H / 2, 0)];
    const foot = [box(w, 1.2, 0.32, 0, 0.6, -d / 2 + 0.02), box(0.32, 1.2, d, -w / 2 + 0.02, 0.6, 0), box(0.32, 1.2, d, w / 2 - 0.02, 0.6, 0)];
    // Wall ribs
    const ribs = [];
    for (let x = -w / 2 + 3; x < w / 2; x += 3) ribs.push(box(0.12, H, 0.1, x, H / 2, -d / 2 + 0.2));
    // Cable trays at 5.4 m, over the cabinet row and out to the lines, with blue control cable laid in them
    const trays = [], cable = [], hangers = [];
    const tray = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1), ang = Math.atan2(-(z2 - z1), x2 - x1), cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
      const along = (l, h, dd, oy, oz) => { const gg = new THREE.BoxGeometry(l, h, dd); gg.translate(0, oy, oz); gg.rotateY(ang); return gg.translate(cx, 0, cz); };
      trays.push(along(len, 0.04, 0.5, 5.4, 0), along(len, 0.14, 0.03, 5.47, 0.25), along(len, 0.14, 0.03, 5.47, -0.25));
      cable.push(along(len, 0.07, 0.3, 5.46, 0));
      for (let s = 0; s <= len; s += 3) { const k = s / len; hangers.push(cyl(0.02, 1.6, x1 + (x2 - x1) * k, 6.2, z1 + (z2 - z1) * k, 6)); }
    };
    tray(-5, -6.0, 7.5, -6.0); tray(-5, -6.0, -5, 1.0); tray(7.5, -6.0, 7.5, 1.0); tray(-5, 1.0, -22, 1.0); tray(7.5, 1.0, 22, 1.0); tray(-2.2, -6.0, -2.2, 0.4);
    // A painted work zone under each machine, a step lighter than the floor, so every machine stands on its own patch
    const pads = MACHINES.filter(mm => !mm.moving && mm.id !== 'racks' && mm.id !== 'garage').map(mm => box(mm.hit[0] + 0.7, 0.004, mm.hit[2] + 0.7, mm.x, 0.0045, mm.z));
    return {
      pads: merged(pads), lines: merged(lines), cols: merged(cols), guards: merged(guards), walls: merged([...walls, ...ribs]), foot: merged(foot),
      trays: merged([...trays, ...hangers]), cable: merged(cable),
    };
  }, []);
  const stripe = useMemo(() => stripeTexture(), []);
  const stripeMat = useMemo(() => m.custom('stripe', '#ffffff', 'std', { map: stripe, roughness: 0.7 }), [m, stripe]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={noRay} material={m.custom('slab', C.page, 'std', { roughness: 0.95 })}>
        <planeGeometry args={[PLANT.w, PLANT.d]} />
      </mesh>
      {AISLES.map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, 0.003, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={noRay} material={m.custom('aisle', C.walk, 'std', { roughness: 0.95 })}>
          <planeGeometry args={[w, d]} />
        </mesh>
      ))}
      <mesh geometry={g.pads} material={m.custom('pad', C.walk, 'std', { roughness: 0.95 })} receiveShadow raycast={noRay} />
      <mesh geometry={g.lines} material={m.yellow} raycast={noRay} />
      {STRIPES.map(([x, z, len, along], i) => {
        const t = stripe.clone(); t.repeat.set(len / 0.6, 1); t.needsUpdate = true;
        return (
          <mesh key={`s${i}`} position={[x, 0.008, z]} rotation={[-Math.PI / 2, 0, along === 'x' ? 0 : Math.PI / 2]} raycast={noRay}>
            <planeGeometry args={[len, 0.3]} />
            <meshStandardMaterial map={t} roughness={0.7} />
          </mesh>
        );
      })}
      <mesh geometry={g.cols} material={m.rule} castShadow raycast={noRay} />
      <mesh geometry={g.guards} material={stripeMat} raycast={noRay} />
      <mesh geometry={g.walls} material={m.custom('wall', C.wall, 'std', { roughness: 0.9 })} receiveShadow raycast={noRay} />
      <mesh geometry={g.foot} material={m.custom('foot', C.band, 'std', { roughness: 0.9 })} raycast={noRay} />
      <mesh geometry={g.trays} material={m.steel} raycast={noRay} />
      <mesh geometry={g.cable} material={m.wire} raycast={noRay} />
    </group>
  );
}
