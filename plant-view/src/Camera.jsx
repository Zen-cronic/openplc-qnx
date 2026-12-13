// The camera: a fixed resting view, drag to turn within limits, and an eased flight to a clicked machine.
import * as THREE from 'three';
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei/core/OrbitControls.js';
import { byId, PLANT } from './layout.js';
import { world } from './world.js';
import { ease } from './geo.js';
import { fitHero, CLEAR } from './hero.js';

export const REST = {
  wide: { pos: [-2.7, 11.2, 19.4], target: [1.3, 0.2, 1.0], fov: 40 },
  tall: { pos: [0.6, 30, 23], target: [0.4, 0, -0.6], fov: 56 },
  // The landing page's first screen: the angle only. On a wide screen fitHero sets the distance and the sideways
  // place from the canvas, so Conveyor 1, its stations and the palletizing robot sit beside the headline.
  hero: { pos: [-2.2, 8.4, 15.6], target: [1.0, 0.3, 2.8], fov: 40 },
  heroTall: { pos: [0.4, 15.5, 16.5], target: [0.2, 0, 2.2], fov: 50 },
};
// fit: { w, h, shift, clear } for the landing page's wide view, where clear is the headline's reach into the canvas in pixels
export function restOf(layout, frame, fit) {
  if (frame !== 'hero') return REST[layout];
  if (layout !== 'wide') return REST.heroTall;
  return fit?.w && fit?.h ? fitHero(REST.hero, fit.w, fit.h, fit.shift, fit.clear ?? CLEAR * fit.w) : REST.hero;
}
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

// Where the camera may go: above the floor, inside the side and back walls, and not so far out that the plant is lost.
// The front of the hall is open, so the camera may stand in front of it.
const LIMIT = {
  target: { x: PLANT.w / 2 - 4, zMin: -PLANT.d / 2 + 3, zMax: PLANT.d / 2 - 3 },
  cam: { x: PLANT.w / 2 - 1.5, zMin: -PLANT.d / 2 + 1.5, zMax: PLANT.d / 2 + 26, yMin: 1.5 },
  dist: [3.5, 42], polar: [0.3, 1.25],
};
const clampV = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function keepInside(pos, target) {
  target.x = clampV(target.x, -LIMIT.target.x, LIMIT.target.x); target.z = clampV(target.z, LIMIT.target.zMin, LIMIT.target.zMax); target.y = clampV(target.y, 0, 3);
  pos.x = clampV(pos.x, -LIMIT.cam.x, LIMIT.cam.x); pos.z = clampV(pos.z, LIMIT.cam.zMin, LIMIT.cam.zMax); pos.y = Math.max(LIMIT.cam.yMin, pos.y);
}

export function CameraRig({ view, layout, reduced, onSettle, shift = 0, frame, clear, look, resetKey = 0, zoom = false, apiRef }) {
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
  const controls = useRef(), flight = useRef(null), placed = useRef(false);
  const rest = () => restOf(layout, frame, { w: size.width, h: size.height, shift, clear: clear?.() });
  const jump = goal => {
    camera.position.set(...goal.pos); camera.fov = goal.fov; camera.updateProjectionMatrix();
    controls.current?.target.set(...goal.target); controls.current?.update(); camera.lookAt(...goal.target);
    flight.current = null; invalidate();
  };
  useEffect(() => {
    const goal = view === 'floor' ? rest() : viewOf(view, layout, camera);
    const from = { pos: camera.position.clone(), target: controls.current?.target.clone() ?? new THREE.Vector3(...goal.target) };
    // The first view is placed, never flown to, so the floor doesn't move as it appears
    const first = !placed.current; placed.current = true;
    if (first) { jump(goal); onSettle?.(); return; }
    if (reduced || !controls.current) {
      camera.position.set(...goal.pos); camera.fov = goal.fov; camera.updateProjectionMatrix();
      controls.current?.target.set(...goal.target); controls.current?.update(); camera.lookAt(...goal.target);
      flight.current = null; invalidate(); onSettle?.(); return;
    }
    flight.current = { from, to: { pos: new THREE.Vector3(...goal.pos), target: new THREE.Vector3(...goal.target) }, fov0: camera.fov, fov1: goal.fov, t: 0, ms: 950 };
    invalidate();
  }, [view, layout, reduced, resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // When the canvas changes size, the resting view is placed again to fit it, unless the reader has moved the view
  useEffect(() => {
    if (!placed.current || view !== 'floor' || frame !== 'hero' || flight.current || world.userMoved) return;
    jump(rest());
  }, [size.width, size.height]); // eslint-disable-line react-hooks/exhaustive-deps
  // A short eased move from where the camera is, or a jump under reduced motion
  const moveTo = (pos, target, ms = 280) => {
    keepInside(pos, target);
    if (reduced || !controls.current) {
      camera.position.copy(pos); controls.current?.target.copy(target); controls.current?.update(); flight.current = null; invalidate(); return;
    }
    flight.current = { from: { pos: camera.position.clone(), target: controls.current.target.clone() }, to: { pos, target }, fov0: camera.fov, fov1: camera.fov, t: 0, ms };
    invalidate();
  };
  // The keyboard's moves: turn round the point the camera looks at, tilt, move along the floor, zoom
  useEffect(() => {
    if (!apiRef) return;
    const here = () => {
      const f = flight.current, target = (f ? f.to.target : controls.current.target).clone(), pos = (f ? f.to.pos : camera.position).clone();
      return { pos, target, sph: new THREE.Spherical().setFromVector3(pos.clone().sub(target)) };
    };
    const place = (target, sph) => target.clone().add(new THREE.Vector3().setFromSpherical(sph));
    apiRef.current = {
      orbit(d) { const { target, sph } = here(); sph.theta += d; moveTo(place(target, sph), target); },
      tilt(d) { const { target, sph } = here(); sph.phi = clampV(sph.phi + d, LIMIT.polar[0], LIMIT.polar[1]); moveTo(place(target, sph), target); },
      zoom(k) { const { target, sph } = here(); sph.radius = clampV(sph.radius * k, LIMIT.dist[0], LIMIT.dist[1]); moveTo(place(target, sph), target); },
      pan(right, ahead) {
        const { pos, target, sph } = here(), step = Math.max(1.2, sph.radius * 0.14);
        const fwd = target.clone().sub(pos).setY(0).normalize(), side = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
        const d = side.multiplyScalar(right * step).add(fwd.multiplyScalar(ahead * step));
        moveTo(pos.add(d), target.add(d));
      },
    };
  }); // eslint-disable-line react-hooks/exhaustive-deps
  // Keyboard focus on a machine's label brings that machine to the middle of the view, at the same distance and angle
  useEffect(() => {
    const m = look && byId.get(look);
    if (!m || !controls.current) return;
    const target = new THREE.Vector3(m.x, 0.6, m.z), pos = camera.position.clone().add(target.clone().sub(controls.current.target));
    moveTo(pos, target, 420);
  }, [look]); // eslint-disable-line react-hooks/exhaustive-deps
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
  // Dragging and zooming stay inside the same limits
  const onChange = () => {
    const c = controls.current; if (!c || flight.current) return;
    const p = camera.position, t = c.target, before = p.clone().add(t);
    keepInside(p, t);
    if (!p.clone().add(t).equals(before)) c.update();
  };
  return (
    <OrbitControls ref={controls} makeDefault enableZoom={zoom} enablePan screenSpacePanning={false} enableDamping dampingFactor={0.12} rotateSpeed={0.45}
      zoomSpeed={0.6} panSpeed={0.8} minDistance={LIMIT.dist[0]} maxDistance={LIMIT.dist[1]} minPolarAngle={LIMIT.polar[0]} maxPolarAngle={LIMIT.polar[1]}
      onChange={onChange} onStart={() => { flight.current = null; world.userMoved = true; }} />
  );
}
