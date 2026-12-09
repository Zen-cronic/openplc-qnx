// 3D plant view: the scene. It draws the line (plant3d-line.js) on its floor, with the camera and the light.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createLight } from './plant3d-light.js';
import { createLine } from './plant3d-line.js';

const CAMERA_MS = 900, FRAME_W = 1920, FRAME_H = 1080, FOV = 20, MAX_PIXELS = FRAME_W * FRAME_H;
const mix = (a, b, k) => a + (b - a) * k;
const easeInOut = k => k < 0.5 ? 4 * k * k * k : 1 - (2 - 2 * k) ** 3 / 2;

export function createScene(canvas, cfg, T, { samples, reduced, film }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: film });
  renderer.setPixelRatio(1);
  const scene = new THREE.Scene();
  const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.05).texture;   // reflections only
  const std = (color, roughness, metalness, reflect = 0.35, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: env, envMapIntensity: reflect, ...extra });
  const line = createLine(scene, cfg, T, std, { reduced }), m = line.m;
  const light = createLight(renderer, scene, { target: m.middle, samples });

  // Floor, and the outline painted round the line while its outputs are safe
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2800, 2100), null); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  const F = { width: 2800, depth: 2100, x: m.middle.x + 20, z: 40 }; floor.position.set(F.x, 0, F.z); scene.add(floor);
  const baked = light.bakeFloor(floor, T.page, F);
  floor.material = new THREE.MeshBasicMaterial({ map: baked.map }); scene.background = baked.background;
  const ring = (P, inset) => {
    const { x0, x1, z0, z1 } = m.floorArea, r = 34 - inset, a = x0 + inset, b = x1 - inset, c = z0 + inset, d = z1 - inset, s = new P();
    s.moveTo(a + r, c); s.lineTo(b - r, c); s.absarc(b - r, c + r, r, -Math.PI / 2, 0); s.lineTo(b, d - r); s.absarc(b - r, d - r, r, 0, Math.PI / 2); s.lineTo(a + r, d); s.absarc(a + r, d - r, r, Math.PI / 2, Math.PI); s.lineTo(a, c + r); s.absarc(a + r, c + r, r, Math.PI, Math.PI * 1.5);
    return s;
  };
  const shape = ring(THREE.Shape, 0); shape.holes.push(ring(THREE.Path, 8));
  const outline = new THREE.Mesh(new THREE.ShapeGeometry(shape, 16), new THREE.MeshBasicMaterial({ map: baked.map, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  { const u = outline.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) - F.x) / F.width + 0.5, 0.5 - (u.getY(i) - F.z) / F.depth); }
  outline.rotation.x = Math.PI / 2; outline.position.y = 0.4; outline.visible = false; scene.add(outline);

  // Camera: two fixed views and one eased move between them
  const VIEWS = {
    line: { t: [m.middle.x + 22, 34, 40], az: -18, el: 35, d: 1700, dy: -98 },
    outputs: { t: [cfg.sensor_to_gate_mm + 8, 92, 0], az: -18, el: 31, d: 1330, dy: -122 },
  };
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 100, 9000);
  let view = 'line', cam = structuredClone(VIEWS.line), camFrom = cam, camK = 1;
  let w = 0, h = 0, cssW = 0, cssH = 0, full = [FRAME_W, FRAME_H], dirty = true;
  const shift = (dx, dy) => camera.setViewOffset(full[0], full[1], dx * full[0] / w, cam.dy + dy * full[1] / h, full[0], full[1]);
  function aimCamera(dt) {
    const moving = camK < 1;
    if (moving) { camK = Math.min(1, camK + dt / CAMERA_MS); const k = easeInOut(camK), b = VIEWS[view]; cam = { t: camFrom.t.map((v, i) => mix(v, b.t[i], k)) }; for (const p of ['az', 'el', 'd', 'dy']) cam[p] = mix(camFrom[p], b[p], k); }
    const az = THREE.MathUtils.degToRad(cam.az), el = THREE.MathUtils.degToRad(cam.el), [x, y, z] = cam.t;
    camera.position.set(x + cam.d * Math.cos(el) * Math.sin(az), y + cam.d * Math.sin(el), z + cam.d * Math.cos(el) * Math.cos(az)); camera.lookAt(x, y, z);
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * full[1] / FRAME_H));
    shift(0, 0); camera.updateMatrixWorld();
    return moving;
  }
  // The rectangle of the picture that holds the machine, in pixels from the lower left
  const corner = new THREE.Vector3();
  function machineArea() {
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
    for (const b of m.bounds) for (let i = 0; i < 8; i++) { corner.set(b[i & 1][0], b[i >> 1 & 1][1], b[i >> 2][2]).project(camera); x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y); }
    const px = (v, n) => Math.min(n, Math.max(0, (v + 1) / 2 * n)), l = Math.floor(px(x0, w)) - 2, b = Math.floor(px(y0, h)) - 2;
    return [Math.max(0, l), Math.max(0, b), Math.ceil(px(x1, w)) + 4 - l, Math.ceil(px(y1, h)) + 4 - b];
  }
  function resize() {
    if (innerWidth === cssW && innerHeight === cssH) return;
    cssW = innerWidth; cssH = innerHeight;
    // The whole 16:9 frame always fits. A wider or taller window shows more floor.
    full = cssW / cssH > FRAME_W / FRAME_H ? [FRAME_H * cssW / cssH, FRAME_H] : [FRAME_W, FRAME_W * cssH / cssW];
    const k = Math.min(devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (cssW * cssH))); w = Math.max(1, Math.round(cssW * k)); h = Math.max(1, Math.round(cssH * k));
    renderer.setSize(w, h, false); light.resize(w, h); dirty = true;
  }

  let key = '', lastOutline = null;
  return {
    renderer, light,
    get view() { return view; },
    setView(v) { if (v === view) return; view = v; camFrom = cam; camK = 0; if (reduced) { cam = structuredClone(VIEWS[v]); camK = 1; } dirty = true; },
    clear() { line.clear(); dirty = true; },
    // look: what the page worked out from the same document (outline colour, the miss to mark)
    draw(v, look, dt) {
      resize();
      let moved = dirty, whole = dirty; dirty = false;
      if (v) {
        moved = line.update(v, look, dt) || moved;
        const k = JSON.stringify(look.outline);
        if (k !== key) { if (outline.visible !== !!look.outline || look.outline !== lastOutline) whole = true; lastOutline = look.outline; key = k; moved = true; outline.visible = !!look.outline; if (look.outline) baked.paint(outline.material, look.outline); }
      }
      if (aimCamera(dt)) moved = whole = true;
      if (moved) light.moving(camera, shift, whole ? null : machineArea()); else light.still(camera, shift);
      shift(0, 0);   // each light sample moves the camera by part of a pixel. The labels must not move with it.
      return moved;
    },
    // Where a part's label points, in page pixels
    place(part) { const p = m.anchors[part].clone().project(camera); return { x: (p.x + 1) / 2 * cssW, y: (1 - p.y) / 2 * cssH }; },
    invalidate() { dirty = true; },
  };
}
