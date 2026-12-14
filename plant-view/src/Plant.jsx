// The whole plant inside the canvas: light, the building, every machine, the click targets and the selection ring.
import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MACHINES } from './layout.js';
import { world } from './world.js';
import { applyDim, C } from './mats.js';
import { Hall } from './Hall.jsx';
import { Conveyor1 } from './Conveyor1.jsx';
import { Controller, Station } from './Records.jsx';
import { Junction, Packing, Palletizer, Bottling } from './Lines.jsx';
import { Racks, Cabinets, Desk, Agv, Forklift, Props } from './Service.jsx';
import { Packaging, Inspection, Sorting, WarnBelt, PumpPair, Tank, Centrifuge, RollupDoor, CrossingLight, GoodsLift } from './Recorded.jsx';
import { Hit, noRay } from './parts.jsx';

const PARTS = {
  line: Conveyor1, controller: Controller, junction: Junction, packing: Packing, palletizer: Palletizer, bottling: Bottling,
  cabinets: Cabinets, desk: Desk, packaging: Packaging, inspection: Inspection, sorting: Sorting, conveyor: WarnBelt,
  startup: PumpPair, tank: Tank, centrifuge: Centrifuge, garage: RollupDoor, semaforo: CrossingLight, elevator: GoodsLift,
};
// Machines that stay lit with a selection: the selected one, and Conveyor 1's controller with it
const KEEP = { line: ['line', 'controller', 'hall'], controller: ['controller', 'line', 'hall'] };

function Ring() {
  const ref = useRef();
  // Light grey, not blue: blue on this floor means Waiting for Start
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: C.light, toneMapped: false, transparent: true, opacity: 0.55 }), []);
  useFrame(() => {
    const id = world.selected, r = ref.current; if (!r) return;
    const m = id && MACHINES.find(x => x.id === id);
    r.visible = !!m;
    if (!m) return;
    const a = world.anchors.get(id), s = Math.hypot(m.hit[0], m.hit[2]) * 0.5 + 0.25;
    r.position.set(a.x, 0.02, a.z); r.scale.setScalar(Math.min(s, 9));
  });
  return <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} material={mat} visible={false} raycast={noRay}><ringGeometry args={[0.975, 1, 96]} /></mesh>;
}

export function Plant({ onPick }) {
  const { invalidate } = useThree();
  // Anchors: where each machine's tag and the selection line attach
  useMemo(() => { for (const m of MACHINES) world.anchors.set(m.id, new THREE.Vector3(m.x, m.tagY, m.z)); }, []);
  useFrame((_, delta) => {
    const keep = world.selected ? new Set([...(KEEP[world.selected] || [world.selected, 'hall'])]) : null;
    if (applyDim(keep, Math.min(delta, 0.1))) invalidate();
  });
  return (
    <group>
      <hemisphereLight args={['#F2EEE8', '#1E1C1B', 1.2]} />
      <directionalLight position={[-14, 26, 18]} intensity={1.45} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}
        shadow-camera-left={-32} shadow-camera-right={32} shadow-camera-top={22} shadow-camera-bottom={-22} shadow-camera-near={1} shadow-camera-far={80} />
      {/* A plain white light from behind and above draws the far edges of every machine, so they stand off the dark floor */}
      <directionalLight position={[10, 16, -26]} intensity={1.0} color="#F2EEE8" />
      <HeroLight />
      <Hall />
      <Racks />
      <Props />
      <Forklift />
      <Agv />
      {MACHINES.map(m => {
        const Part = m.station ? Station : PARTS[m.id];
        return Part ? <Part key={m.id} id={m.id} position={[m.x, 0, m.z]} /> : null;
      })}
      {MACHINES.map(m => (m.moving ? null : <Hit key={`h${m.id}`} id={m.id} size={m.hit} position={[m.x, m.hit[1] / 2, m.z]} onPick={onPick} />))}
      <AgvHit onPick={onPick} />
      <Ring />
    </group>
  );
}
// A warm key over Conveyor 1, so the hero reads first on the night floor
function HeroLight() {
  const light = useRef(), target = useMemo(() => new THREE.Object3D(), []);
  useMemo(() => target.position.set(0, 0.8, 3.6), [target]);
  return (<>
    <primitive object={target} />
    <spotLight ref={light} position={[-1, 10, 9]} angle={0.36} penumbra={0.75} intensity={190} distance={26} decay={1.5} color="#FFF4E6" target={target} />
  </>);
}
// The carrier's click target rides with it
function AgvHit({ onPick }) {
  const ref = useRef();
  useFrame(() => { const a = world.anchors.get('agv'); if (ref.current && a) ref.current.position.set(a.x, 0, a.z); });
  return <group ref={ref}><Hit id="agv" size={[2.0, 1.4, 2.0]} onPick={onPick} /></group>;
}
