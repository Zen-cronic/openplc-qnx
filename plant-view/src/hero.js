// The landing page's resting view, fitted to the canvas. The headline covers the left of the floor, so the view keeps
// Conveyor 1, its controller, the four stations with their labels and the palletizing robot's cell inside the part
// of the canvas right of the headline, below the view buttons and above the hint. It keeps one viewing angle and
// moves nearer or further, and sideways, to fit, so a wide screen frames by its shape rather than one fixed distance.
import * as THREE from 'three';

// Points to keep in view, in metres, each with the room in pixels its label or lamp needs round it: [x, y, z, left, right, up]
const KEEP = [
  // Conveyor 1's ends and its label, with the state word and leader under the name
  [-3.9, 0, 5.2, 0, 0, 0], [3.9, 0, 1.8, 0, 0, 0], [0, 2.2, 3.5, 70, 70, 64],
  // The controller cabinet behind it
  [-3.2, 2.2, 0.0, 0, 0, 0],
  // The four stations: their feet at the front, and their labels
  [-4.2, 0, 7.6, 0, 0, 0], [4.2, 0, 7.6, 0, 0, 0],
  [-3.6, 2.0, 7.2, 72, 72, 34], [-1.2, 2.0, 7.2, 64, 64, 34], [1.2, 2.0, 7.2, 64, 64, 34], [3.6, 2.0, 7.2, 64, 64, 34],
  // The palletizing robot: its pedestal, the arm's top and the reach of its swing over the pallet and the pick
  [9.6, 0, 1.6, 0, 0, 0], [9.6, 3.0, 1.6, 0, 0, 0], [11.2, 2.4, 2.8, 0, 0, 0], [11.2, 2.4, 0.4, 0, 0, 0], [11.2, 0, 2.8, 0, 0, 0],
];
// Room kept clear at the canvas edges, in pixels: the view buttons at the top right, the hint at the foot
const EDGE = { left: 28, right: 36, top: 84, bottom: 84 };
// Without a headline to measure (the plant's own preview), the headline is taken to cover this share of the width
export const CLEAR = 0.355;

const cam = new THREE.PerspectiveCamera();
const v = new THREE.Vector3();
// base: { pos, target, fov } gives the angle. Returns { pos, target, fov } that fits KEEP into the free part of a w by h
// canvas drawn with the view offset `shift`, with `clear` pixels at the left covered by the headline.
export function fitHero(base, w, h, shift = 0, clear = CLEAR * w) {
  const target0 = new THREE.Vector3(...base.target), back = new THREE.Vector3(...base.pos).sub(target0);
  let dist = back.length();
  back.normalize();
  const right = new THREE.Vector3(back.z, 0, -back.x).normalize(), ahead = new THREE.Vector3(-back.x, 0, -back.z).normalize();
  const box = { l: clear + EDGE.left, r: w - EDGE.right, t: EDGE.top, b: h - EDGE.bottom };
  cam.fov = base.fov; cam.aspect = w / h; cam.near = 0.5; cam.far = 160;
  cam.setViewOffset(w, h, -shift * w, 0, w, h);
  let side = 0, fwd = 0;
  const target = new THREE.Vector3();
  const place = () => {
    target.copy(target0).addScaledVector(right, side).addScaledVector(ahead, fwd);
    cam.position.copy(target).addScaledVector(back, dist); cam.lookAt(target); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  };
  const span = () => {
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const [x, y, z, ml, mr, mu] of KEEP) {
      v.set(x, y, z).project(cam);
      const px = (v.x + 1) / 2 * w, py = (1 - v.y) / 2 * h;
      l = Math.min(l, px - ml); r = Math.max(r, px + mr); t = Math.min(t, py - mu); b = Math.max(b, py);
    }
    return { l, r, t, b };
  };
  for (let i = 0; i < 40; i++) {
    place();
    const s = span();
    const k = Math.max((s.r - s.l) / (box.r - box.l), (s.b - s.t) / (box.b - box.t));
    dist = Math.min(40, Math.max(6, dist * (1 + (k - 1) * 0.8)));
    // Pixels per metre at the target, to turn the leftover offset into a move along the floor
    const ppm = h / (2 * Math.tan(THREE.MathUtils.degToRad(base.fov) / 2) * dist);
    side -= ((box.l + box.r) / 2 - (s.l + s.r) / 2) / ppm * 0.8;
    fwd += ((box.t + box.b) / 2 - (s.t + s.b) / 2) / ppm * 0.8 / Math.max(0.3, Math.abs(back.y));
  }
  place();
  return { pos: cam.position.toArray(), target: target.toArray(), fov: base.fov, span: span(), box };
}
