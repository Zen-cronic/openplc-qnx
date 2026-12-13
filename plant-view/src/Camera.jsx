// The camera: a fixed resting view, drag to turn within limits, and an eased flight to a clicked machine.
import * as THREE from 'three';
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei/core/OrbitControls.js';
import { byId } from './layout.js';
import { world } from './world.js';
import { ease } from './geo.js';

export const REST = {
  wide: { pos: [-2.7, 11.2, 19.4], target: [1.3, 0.2, 1.0], fov: 40 },
  tall: { pos: [0.6, 30, 23], target: [0.4, 0, -0.6], fov: 56 },
  // The landing page's first screen: lower and nearer, so Conveyor 1 and its stations fill the frame beside the headline
  hero: { pos: [-2.2, 8.4, 15.6], target: [1.0, 0.3, 2.8], fov: 40 },
  heroTall: { pos: [0.4, 15.5, 16.5], target: [0.2, 0, 2.2], fov: 50 },
};
export const restOf = (layout, frame) => (frame === 'hero' ? (layout === 'wide' ? REST.hero : REST.heroTall) : REST[layout]);
// The view that frames one machine. The card takes the right side on a wide screen, so the machine sits left of centre.
export function viewOf(id, layout, camera) {
  const m = byId.get(id);
  if (!m) return REST[layout];
  const r = Math.hypot(m.hit[0], m.hit[1], m.hit[2]) / 2, fov = THREE.MathUtils.degToRad(camera.fov);
  const dist = Math.max(4.2, 1.25 * r / Math.sin(fov / 2) * (layout === 'tall' ? 1.45 : 1));
  const elev = THREE.MathUtils.degToRad(layout === 'tall' ? 44 : 32), az = THREE.MathUtils.degToRad(-12);
  const a = world.anchors.get(id), cy = Math.min(m.hit[1] / 2, 1.5);
  const target = new THREE.Vector3(a.x, cy, a.z);
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev));
  const pos = target.clone().addScaledVector(dir, dist);
  if (layout === 'wide') { const right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)); target.addScaledVector(right, dist * 0.2); pos.addScaledVector(right, dist * 0.2); }
  else { target.y -= dist * 0.3; pos.y -= dist * 0.3; }
  return { pos: pos.toArray(), target: target.toArray(), fov: REST[layout].fov };
}

export function CameraRig({ view, layout, reduced, onSettle, shift = 0, frame }) {
  const { camera, invalidate, size } = useThree();
  // On the landing page the headline covers the left of the floor, so the resting view is drawn shifted right by
  // this share of the width. With a machine open, the card takes the right side, so the shift eases to two thirds and
  // the machine sits between the headline and the card.
  const offset = useRef(null);
  useFrame((_, delta) => {
    if (!shift) return;
    const goal = layout !== 'wide' ? 0 : view === 'floor' ? shift : shift * 0.66, o = offset.current ?? goal;
    const next = reduced || offset.current == null ? goal : o + (goal - o) * (1 - Math.exp(-6 * Math.min(delta, 0.05)));
    const done = Math.abs(next - goal) < 0.001 ? goal : next;
    if (done !== offset.current || camera.view?.fullWidth !== size.width || camera.view?.fullHeight !== size.height) {
      offset.current = done;
      camera.setViewOffset(size.width, size.height, -done * size.width, 0, size.width, size.height);
      camera.updateProjectionMatrix();
      if (done !== goal) invalidate();
    }
  });
  const controls = useRef(), flight = useRef(null);
  useEffect(() => {
    const goal = view === 'floor' ? restOf(layout, frame) : viewOf(view, layout, camera);
    const from = { pos: camera.position.clone(), target: controls.current?.target.clone() ?? new THREE.Vector3(...goal.target) };
    if (reduced || !controls.current) {
      camera.position.set(...goal.pos); camera.fov = goal.fov; camera.updateProjectionMatrix();
      controls.current?.target.set(...goal.target); controls.current?.update(); camera.lookAt(...goal.target);
      flight.current = null; invalidate(); onSettle?.(); return;
    }
    flight.current = { from, to: { pos: new THREE.Vector3(...goal.pos), target: new THREE.Vector3(...goal.target) }, fov0: camera.fov, fov1: goal.fov, t: 0, ms: 950 };
    invalidate();
  }, [view, layout, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, delta) => {
    const f = flight.current; if (!f) return;
    f.t += Math.min(delta, 0.05) * 1000;
    const k = ease(Math.min(1, f.t / f.ms));
    camera.position.lerpVectors(f.from.pos, f.to.pos, k);
    controls.current.target.lerpVectors(f.from.target, f.to.target, k);
    camera.fov = f.fov0 + (f.fov1 - f.fov0) * k; camera.updateProjectionMatrix();
    controls.current.update();
    if (k >= 1) { flight.current = null; onSettle?.(); } else invalidate();
  });
  return (
    <OrbitControls ref={controls} makeDefault enableZoom={false} enablePan={false} enableDamping dampingFactor={0.12} rotateSpeed={0.45}
      minPolarAngle={0.45} maxPolarAngle={1.15} onStart={() => { flight.current = null; world.userMoved = true; }} />
  );
}
