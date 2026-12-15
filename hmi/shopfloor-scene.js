// Floor view: the building, conveyor 1 with its controller, the other machines, the light and the camera.
//
// Units are millimetres, y is up, x runs along the back wall and z toward the open front. Conveyor 1 is drawn at
// LINE_SCALE times its own drawing, so it stands at the size of the machines around it. Nothing here moves by itself:
// conveyor 1 follows its state documents and every other machine follows its program's replay.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createLight } from './plant3d-light.js';
import { createLine } from './plant3d-line.js';
import { textTexture } from './plant3d-machine.js';
import { makeKit, block, rod, turned, cable, QUARTER } from './shopfloor-kit.js';
import { finishes } from './plant3d-palette.js';
import { sortingLine, packagingLine, rollUpDoor, crossingLight, pumpPair, warningBelt, tankUnit, inspectionUnit, centrifugeUnit, liftPanel, recordStations } from './shopfloor-machines.js';

const { tr } = globalThis.HMI_I18N;
export const LINE_SCALE = 6;
const FRAME_W = 1920, FRAME_H = 1080, FOV = 20, MAX_PIXELS = FRAME_W * FRAME_H, CAMERA_MS = 1000;
const ROOM_X1 = 9800, ROOM = { x0: -13000, x1: ROOM_X1, z0: -8200, z1: 5600, wall: 4600 };
const FLOOR = { x: -1600, z: -1500, width: 28000, depth: 18000 };
const DOOR = { x: 5600, w: 3600, h: 3800 };
// Where the other machines stand: [machine, program, x, z, turn, build start ms, height]
const SPOTS = [
  [tankUnit, 'tank', -11500, 2900, 0, 950, 3100],
  [inspectionUnit, 'inspection', -8200, 1500, 0, 1000, 2100],
  [centrifugeUnit, 'centrifuge', -8200, 4100, 0, 1050, 1300],
  [warningBelt, 'conveyor', 3600, 3300, 0, 1150, 2400],
  [pumpPair, 'startup', 5300, -700, 0, 1200, 1600],
  [liftPanel, 'elevator', ROOM_X1 - 1950, 3000, -QUARTER, 1250, 4400],
];
const mix = (a, b, k) => a + (b - a) * k;
const clamp01 = k => Math.min(1, Math.max(0, k));
const easeInOut = k => k < 0.5 ? 4 * k * k * k : 1 - (2 - 2 * k) ** 3 / 2;
const easeOut = k => 1 - (1 - k) ** 3;

// Floor paint on sealed concrete: the concrete with its joints and wear, yellow aisle lines and crossing, keep-clear
// hatching at the door, white machine zones. Colours from the shared palette. The bake multiplies this by white light.
function floorMarks(withStations, T) {
  const F = finishes(), W = 4096, H = Math.round(W * FLOOR.depth / FLOOR.width), k = W / FLOOR.width;
  const px = x => (x - FLOOR.x + FLOOR.width / 2) * k, pz = z => (z - FLOOR.z + FLOOR.depth / 2) * k;
  const map = textTexture(W, H, g => {
    g.fillStyle = F.concrete.color; g.fillRect(0, 0, W, H);
    // Wear: soft lighter and darker patches as a trowelled slab has, a dark band of dirt along the walls, and tyre
    // tracks down the vehicle aisle
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 260; i++) {
      const x = rnd() * W, y = rnd() * H, r = (300 + rnd() * 1400) * k, dark = rnd() > 0.5, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, dark ? T.wearDark : T.wearLight); gr.addColorStop(1, T.wearClear); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const along = (x0, z0, x1, z1) => { const gr = g.createLinearGradient(px(x0), pz(z0), px(x1), pz(z1)); gr.addColorStop(0, T.dirt); gr.addColorStop(1, T.wearClear); return gr; };
    g.fillStyle = along(0, ROOM.z0, 0, ROOM.z0 + 700); g.fillRect(px(ROOM.x0), pz(ROOM.z0), px(ROOM.x1) - px(ROOM.x0), 700 * k);
    g.fillStyle = along(ROOM.x1, 0, ROOM.x1 - 700, 0); g.fillRect(px(ROOM.x1 - 700), pz(ROOM.z0), 700 * k, pz(ROOM.z1) - pz(ROOM.z0));
    for (const x of [-6100, -5500]) { g.fillStyle = T.tyres; g.fillRect(px(x) - 90 * k, pz(ROOM.z0), 180 * k, pz(ROOM.z1) - pz(ROOM.z0)); }
    g.fillStyle = T.joint;
    for (let x = ROOM.x0; x <= ROOM.x1; x += 6000) g.fillRect(px(x) - 1.5, pz(ROOM.z0), 3, pz(ROOM.z1) - pz(ROOM.z0));
    for (let z = ROOM.z0 + 6000; z <= ROOM.z1; z += 6000) g.fillRect(px(ROOM.x0), pz(z) - 1.5, px(ROOM.x1) - px(ROOM.x0), 3);
    let paint = F.aisleLine.color;
    const line = (x0, z0, x1, z1, w = 100) => { g.fillStyle = paint; g.fillRect(px(Math.min(x0, x1)) - w * k / 2 * (x0 === x1), pz(Math.min(z0, z1)) - w * k / 2 * (z0 === z1), Math.max(w * k, Math.abs(px(x1) - px(x0))), Math.max(w * k, Math.abs(pz(z1) - pz(z0)))); };
    // Vehicle aisle along z, the walkway along x, and its crossing
    for (const x of [-6700, -4900]) { line(x, ROOM.z0, x, -3050); line(x, -2150, x, ROOM.z1); }
    for (const z of [-3050, -2150]) { line(ROOM.x0, z, -6700, z, 80); line(-4900, z, 4600, z, 80); }
    g.fillStyle = F.zoneLine.color; for (let x = -6550; x < -4950; x += 300) g.fillRect(px(x), pz(-2980), 150 * k, 760 * k);
    // Keep clear in front of the door
    const d0 = DOOR.x - DOOR.w / 2 - 200, d1 = DOOR.x + DOOR.w / 2 + 200, z1 = ROOM.z0 + 2100;
    line(d0, ROOM.z0, d0, z1); line(d1, ROOM.z0, d1, z1); line(d0, z1, d1, z1);
    g.save(); g.beginPath(); g.rect(px(d0), pz(ROOM.z0), px(d1) - px(d0), pz(z1) - pz(ROOM.z0)); g.clip(); g.strokeStyle = paint; g.lineWidth = 90 * k;
    for (let x = d0 - 2500; x < d1; x += 450) { g.beginPath(); g.moveTo(px(x), pz(z1)); g.lineTo(px(x + 2100), pz(ROOM.z0)); g.stroke(); }
    g.restore();
    // Machine zones
    paint = F.zoneLine.color; g.strokeStyle = paint; g.lineWidth = 60 * k; g.setLineDash([300 * k, 200 * k]);
    const zones = [[-12400, -5800, -7300, -500], [-2600, -6600, 4300, -3500], [-12700, 700, -6900, 5200], [2700, 2500, 7600, 4300], [3600, -1900, 7100, 400]];
    if (withStations) zones.push([-4720, 3470, 2320, 4740]);
    for (const [x0, z0, x1, z1] of zones) g.strokeRect(px(x0), pz(z0), px(x1) - px(x0), pz(z1) - pz(z0));
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function createFloorScene(canvas, cfg, T, { samples, reduced, film, replays, records, heroFrame = false, interactive = !heroFrame, bake = {} }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: film });
  renderer.setPixelRatio(1); renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.05).texture;
  const std = (color, roughness, metalness, reflect = 0.35, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: env, envMapIntensity: reflect, ...extra });
  const kit = makeKit(std, T), { M, put, foot } = kit;
  const pieces = [];   // what the opening builds, in order: [group, start ms, top of the group]
  const piece = (g, start, top) => { pieces.push({ g, start, top }); return g; };
  const holder = (x, z, ry = 0) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); return g; };

  // Building: two walls with a plinth, panel joints and a strip of high windows, steel columns, racks with loads
  const walls = holder(0, 0);
  {
    const back = (x0, x1, y0 = 0, y1 = ROOM.wall) => put(block(x1 - x0, y1 - y0, 200, 6), M.wall, (x0 + x1) / 2, (y0 + y1) / 2, ROOM.z0 - 100);
    back(ROOM.x0, DOOR.x - DOOR.w / 2); back(DOOR.x + DOOR.w / 2, ROOM.x1 + 200); back(DOOR.x - DOOR.w / 2, DOOR.x + DOOR.w / 2, DOOR.h, ROOM.wall);
    put(block(200, ROOM.wall, ROOM.z1 - ROOM.z0, 6), M.wall, ROOM.x1 + 100, ROOM.wall / 2, (ROOM.z0 + ROOM.z1) / 2);
    for (const [x0, x1] of [[ROOM.x0, DOOR.x - DOOR.w / 2], [DOOR.x + DOOR.w / 2, ROOM.x1]]) put(block(x1 - x0, 1200, 30, 4), M.plinth, (x0 + x1) / 2, 600, ROOM.z0 + 15);
    put(block(30, 1200, ROOM.z1 - ROOM.z0, 4), M.plinth, ROOM.x1 - 15, 600, (ROOM.z0 + ROOM.z1) / 2);
    for (let x = ROOM.x0 + 1500; x < ROOM.x1; x += 1500) if (Math.abs(x - DOOR.x) > DOOR.w / 2 + 300) put(block(24, ROOM.wall - 1300, 16, 3), M.plinth, x, 1250 + (ROOM.wall - 1300) / 2, ROOM.z0 + 8);
    for (let z = ROOM.z0 + 1500; z < ROOM.z1; z += 1500) put(block(16, ROOM.wall - 1300, 24, 3), M.plinth, ROOM.x1 - 8, 1250 + (ROOM.wall - 1300) / 2, z);
    for (let x = ROOM.x0 + 300; x < ROOM.x1 - 1200; x += 1500) if (Math.abs(x + 600 - DOOR.x) > DOOR.w / 2 + 900) put(block(1200, 500, 40, 4), M.window, x + 600, 3800, ROOM.z0 + 20);
    for (let z = ROOM.z0 + 1800; z < ROOM.z1 - 1200; z += 1500) put(block(40, 500, 1200, 4), M.window, ROOM.x1 - 20, 3800, z + 600);
    // Columns along the back wall
    for (const x of [-7000, -1000, 2400]) {
      put(block(320, ROOM.wall, 40, 4), M.column, x, ROOM.wall / 2, ROOM.z0 + 180); put(block(320, ROOM.wall, 40, 4), M.column, x, ROOM.wall / 2, ROOM.z0 + 460); put(block(30, ROOM.wall, 280, 4), M.column, x, ROOM.wall / 2, ROOM.z0 + 320);
      // A yellow protector round the foot of each column, where a forklift could hit it
      put(block(440, 600, 400, 20, 2), M.protector, x, 300, ROOM.z0 + 330);
    }
    // Bollards either side of the door
    for (const x of [DOOR.x - DOOR.w / 2 - 350, DOOR.x - DOOR.w / 2 - 800, DOOR.x + DOOR.w / 2 + 350, DOOR.x + DOOR.w / 2 + 800]) { put(rod(70, 1100, 20), M.protector, x, 550, ROOM.z0 + 500); put(turned(75, 20, 6, 20), M.dark, x, 1110, ROOM.z0 + 500); }
    kit.flush(walls);
  }
  piece(walls, 0, ROOM.wall);
  // Outside, seen through the door
  { const g = new THREE.Mesh(new THREE.PlaneGeometry(8000, 6000), new THREE.MeshBasicMaterial({ color: T.outside })); g.rotation.x = -Math.PI / 2; g.position.set(DOOR.x, -2, ROOM.z0 - 3100); scene.add(g); }

  // Pallet racks: against the back wall on the left, and along the right wall
  const rack = (g, bays) => {
    const BAY = 2700, D = 1100, LEVELS = [0, 1500, 3000];
    for (let i = 0; i <= bays; i++) for (const z of [0, D]) { put(block(90, 3600, 90, 4), M.rackUpright, i * BAY, 1800, z); put(block(160, 12, 160, 3), M.dark, i * BAY, 6, z); }
    for (let i = 0; i < bays; i++) {
      for (const y of LEVELS.slice(1)) for (const z of [0, D]) put(block(BAY - 90, 120, 60, 4), M.rackBeam, i * BAY + BAY / 2, y, z);
      for (const y of LEVELS) for (const j of [0, 1]) {
        const cx = i * BAY + 680 + j * 1340, base = y + (y ? 60 : 0);
        put(block(1200, 140, 1000, 6), M.pallet, cx, base + 70, D / 2);
        const k = (i * 7 + j * 3 + y / 1500 * 5) % 4, lh = [820, 640, 0, 760][k];
        if (lh) put(block(1100, lh, 940, 24), M.load, cx, base + 140 + lh / 2, D / 2);
      }
    }
    for (let i = 0; i <= bays; i++) for (let y = 300; y < 3500; y += 600) put(rod(14, D, 8), M.rackUpright, i * BAY, y, D / 2, QUARTER);
  };
  const rackBack = holder(-12600, ROOM.z0 + 200); rack(rackBack, 2); kit.flush(rackBack); piece(rackBack, 250, 3600);
  const rackRight = holder(ROOM.x1 - 1300, -2400, -QUARTER); rack(rackRight, 1); kit.flush(rackRight); piece(rackRight, 350, 3600);
  // Pallets waiting by the door
  const stack = holder(DOOR.x - 3200, ROOM.z0 + 2900);
  for (const [x, z, n] of [[0, 0, 2], [1350, 0, 1], [0, 1150, 1]]) for (let i = 0; i < n; i++) put(block(1200, 140, 1000, 6), M.pallet, x, 70 + i * 150, z);
  put(block(1100, 760, 940, 24), M.load, 1350, 140 + 380, 0);
  kit.flush(stack); piece(stack, 450, 1100);

  // Conveyor 1, at LINE_SCALE, with its controller behind it
  const lineGroup = holder(-1300, 900); lineGroup.scale.setScalar(LINE_SCALE);
  const line = createLine(lineGroup, cfg, T, std, { reduced }), m = line.m;
  piece(lineGroup, 1300, 300 * LINE_SCALE);
  const toWorld = v => lineGroup.localToWorld(v.clone());
  lineGroup.updateMatrixWorld(true);
  const CAB = { x: -3900, z: -1300 };
  const cab = holder(CAB.x, CAB.z);
  {
    put(block(1240, 100, 520, 6), M.dark, 0, 50, 0);
    put(block(1200, 2000, 500, 10, 3), M.cabinet, 0, 1100, 0);
    put(block(8, 1900, 8, 2), M.slot, 0, 1100, 252);
    for (const x of [-560, 560]) for (const y of [350, 1850]) put(rod(10, 30, 12), M.steel, x, y, 252, QUARTER);
    put(block(30, 160, 40, 8), M.dark, -60, 1100, 262); put(block(30, 160, 40, 8), M.dark, 60, 1100, 262);
    // Left door: a window onto the DIN rail, with the controller, a power supply and terminals
    put(block(440, 640, 6, 3), M.slot, -300, 1350, 252); put(block(460, 20, 14, 3), M.frame, -300, 1675, 256); put(block(460, 20, 14, 3), M.frame, -300, 1025, 256);
    for (const y of [1550, 1300, 1120]) put(block(380, 24, 6, 2), M.steel, -300, y, 257);
    put(block(150, 140, 26, 5), M.dark, -370, 1550, 268); put(block(70, 110, 24, 4), M.frame, -230, 1550, 266); put(block(70, 110, 24, 4), M.frame, -150, 1550, 266);
    for (let i = 0; i < 13; i++) put(block(18, 70, 20, 2), i % 3 ? M.frame : M.dark, -444 + i * 24, 1300, 264);
    put(block(380, 50, 18, 3), M.dark, -300, 1180, 262);
    put(cable([[300, 200, 260], [300, 60, 320], [300, 30, 500]], 30), M.rubber);
    kit.flush(cab);
  }
  piece(cab, 1100, 2100);
  const duct = holder(0, 0);
  put(block(300, 40, 1200, 12), M.dark, CAB.x + 300, 20, CAB.z + 850);
  { const drive = toWorld(m.anchors.motor); put(block(drive.x - CAB.x - 300, 40, 300, 12), M.dark, (CAB.x + 300 + drive.x) / 2, 20, CAB.z + 1300); put(block(300, 40, Math.abs(drive.z - CAB.z - 1300) + 150, 12), M.dark, drive.x, 20, (drive.z + CAB.z + 1300) / 2); kit.flush(duct); }
  piece(duct, 1200, 40);
  // Right door: the controller's screen and two lamps that follow the state documents
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 512; screenCanvas.height = 300;
  const screenMap = new THREE.CanvasTexture(screenCanvas); screenMap.colorSpace = THREE.SRGBColorSpace;
  { const s = new THREE.Mesh(new THREE.PlaneGeometry(360, 211), new THREE.MeshBasicMaterial({ map: screenMap, toneMapped: false })); s.position.set(300, 1500, 263.5); cab.add(s); kit.put(block(400, 250, 16, 6), M.dark, 300, 1500, 254); kit.flush(cab); }
  const cabRun = kit.lamp(cab, T.lamp, 200, 1180, 252, { r: 34 }), cabSafe = kit.lamp(cab, T.alarm, 400, 1180, 252, { r: 34 });
  kit.print(cab, tr('Outputs live'), 200, 46, 200, 1090, 256); kit.print(cab, tr('Outputs safe', 'state'), 200, 46, 400, 1090, 256);
  let screenKey = '';
  const drawScreen = (doc) => {
    const running = doc.plc.state === 'RUNNING', k = `${doc.plc.state}${doc.plc.program}${doc.supervisor.state}`;
    if (k === screenKey) return false; screenKey = k;
    const g = screenCanvas.getContext('2d'); g.fillStyle = T.ink; g.fillRect(0, 0, 512, 300);
    g.fillStyle = T.onBand; g.font = '600 46px "Barlow Semi Condensed"'; g.fillText(tr('OpenPLC runtime'), 32, 70);
    g.font = '400 36px "B612"'; g.fillStyle = T.page;
    g.fillText(tr({ RUNNING: 'Runtime running', TRANSITIONING: 'Runtime starting' }[doc.plc.state] ?? 'Runtime stopped'), 32, 150); g.fillText(running && doc.plc.program ? doc.plc.program : tr('No program'), 32, 205);
    g.fillText(tr(doc.supervisor.state === 'SAFE_STATE' ? 'Outputs held safe' : 'Outputs live'), 32, 260);
    screenMap.needsUpdate = true; return true;
  };

  // The machines other people's programs run
  const machines = [];
  // A machine whose program has no recording is not drawn at all: nothing would stand behind its movements
  const place = (make, program, x, z, ry, start, top, ...extra) => {
    if (!replays[program]) return null;
    const g = holder(x, z, ry), mach = make(kit, T, g, ...extra); mach.group = g; mach.replay = replays[program]; machines.push(mach); piece(g, start, top); return mach;
  };
  place(packagingLine, 'packaging', -11800, -3000, 0, 500, 2900);
  place(sortingLine, 'sorting', -2200, -5100, 0, 700, 2300);
  place(rollUpDoor, 'garage', DOOR.x, ROOM.z0 - 100, 0, 150, ROOM.wall, replays.garage);
  place(crossingLight, 'semaforo', -4700, -3300, 0, 900, 3500);
  for (const [make, program, x, z, ry, start, top] of SPOTS) place(make, program, x, z, ry, start, top);
  const row = records ? holder(0, 0) : null;
  const stations = row ? recordStations(kit, T, row, records, CAB, heroFrame) : [];
  const equipment = new Map([...machines, ...stations].map(item => [item.program, item]));
  const desk = equipment.get('modbus');
  // After freeze the station groups no longer own all of their fittings.
  const bounds = new Map();
  if (interactive) {
    bounds.set('line', new THREE.Box3().setFromObject(lineGroup));
    bounds.set('controller', new THREE.Box3().setFromObject(cab));
    for (const [id, item] of equipment) bounds.set(id, new THREE.Box3().setFromObject(item.group));
  }
  // No moving parts in the row. Merge its fittings across all four stations before the shadow bake.
  if (row) freeze(row);
  scene.updateMatrixWorld(true);

  // Light and the floor, with every shadow that never moves baked in once
  const light = createLight(renderer, scene, { target: new THREE.Vector3(FLOOR.x, 0, FLOOR.z), samples, half: [17000, 12500], reach: 24000, maps: [2048, 1024], blur: [2.4, 2], normalBias: 7 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR.width, FLOOR.depth), null); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  floor.position.set(FLOOR.x, 0, FLOOR.z); scene.add(floor);
  const marks = floorMarks(!!row, T);
  const baked = light.bakeFloor(floor, T.white, { ...FLOOR, map: marks, size: 4096, samples: 160, maps: [8192, 4096], ...bake });
  // The building and racks stand still and far from the machines: their shadows are in the floor now, so the live
  // frames skip them
  for (const g of [walls, rackBack, rackRight, stack, row]) g?.traverse(o => { if (o.isMesh) o.castShadow = false; });
  floor.material = new THREE.MeshBasicMaterial({ map: baked.map }); scene.background = new THREE.Color(finishes().concrete.color);
  // Before the opening has built the machines, the floor shows no shadows: a plain copy fades out over the baked one
  const plain = new THREE.Mesh(floor.geometry, new THREE.MeshBasicMaterial({ map: marks, color: T.white, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  plain.rotation.x = -Math.PI / 2; plain.position.copy(floor.position); plain.position.y = 0.5; scene.add(plain);

  // The outline painted round conveyor 1 while its outputs are safe
  const area = m.floorArea, a0 = toWorld(new THREE.Vector3(area.x0, 0, area.z0)), a1 = toWorld(new THREE.Vector3(area.x1, 0, area.z1));
  const ring = (P, min, max, inset) => {
    const r = 200 - inset, a = min.x + inset, b = max.x - inset, c = min.z + inset, d = max.z - inset, s = new P();
    s.moveTo(a + r, c); s.lineTo(b - r, c); s.absarc(b - r, c + r, r, -Math.PI / 2, 0); s.lineTo(b, d - r); s.absarc(b - r, d - r, r, 0, Math.PI / 2); s.lineTo(a + r, d); s.absarc(a + r, d - r, r, Math.PI / 2, Math.PI); s.lineTo(a, c + r); s.absarc(a + r, c + r, r, Math.PI, Math.PI * 1.5);
    return s;
  };
  const border = (min, max, thickness) => {
    const shape = ring(THREE.Shape, min, max, 0);
    shape.holes.push(ring(THREE.Path, min, max, thickness));
    return new THREE.ShapeGeometry(shape, 16);
  };
  const paint = { side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const outline = new THREE.Mesh(border(a0, a1, 48), new THREE.MeshBasicMaterial({ ...paint, map: baked.map }));
  { const u = outline.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) - FLOOR.x) / FLOOR.width + 0.5, 0.5 - (u.getY(i) - FLOOR.z) / FLOOR.depth); }
  outline.rotation.x = Math.PI / 2; outline.position.y = 1; outline.visible = false; scene.add(outline);

  let selection, selected = null;
  function select(id) {
    if (id === selected || (id && !bounds.has(id))) return;
    selected = id;
    dirty = true;
    if (!id) { selection.visible = false; return; }
    const { min, max } = bounds.get(id).clone().expandByScalar(150);
    const geometry = border(min, max, 40);
    if (!selection) {
      selection = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ ...paint, toneMapped: false }));
      selection.rotation.x = Math.PI / 2; selection.position.y = 2;
      scene.add(selection);
    } else {
      selection.geometry.dispose();
      selection.geometry = geometry;
    }
    selection.material.color.set(T.select);
    selection.visible = true;
  }

  // The opening: each group is drawn from the floor up, cut by a rising plane, one after another
  const BUILD_MS = 700;
  for (const p of pieces) {
    p.plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    p.g.traverse(o => { if (o.isMesh) { const was = o.material; o.material = was.clone(); Object.assign(o.material, { onBeforeCompile: was.onBeforeCompile, customProgramCacheKey: was.customProgramCacheKey, clippingPlanes: [p.plane], clipShadows: true }); o.userData.built = [was, o.material]; } });
  }
  const buildEnd = Math.max(...pieces.map(p => p.start)) + BUILD_MS;
  // Once the floor stands, the parts of a group that never move or relight are drawn as one mesh per material, so a
  // frame issues a few hundred fewer draws. Parts marked with kit.moves(), labels and textured parts stay as they are.
  function freeze(root) {
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert(), bins = new Map();
    const still = o => { for (let p = o; p && p !== root; p = p.parent) if (p.userData.moves) return false; return true; };
    root.traverse(o => {
      if (!o.isMesh || !o.visible || o.material.transparent || o.material.map || !still(o)) return;
      if (!bins.has(o.material)) bins.set(o.material, new Map());
      const byShadow = bins.get(o.material), k = `${o.castShadow} ${o.receiveShadow}`;
      if (!byShadow.has(k)) byShadow.set(k, []);
      byShadow.get(k).push(o);
    });
    for (const [material, byShadow] of bins) for (const list of byShadow.values()) {
      if (list.length < 2) continue;
      const geos = list.map(o => {
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
        g.morphAttributes = {}; g.clearGroups();
        return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      });
      const merged = new THREE.Mesh(mergeGeometries(geos), material);
      merged.castShadow = list[0].castShadow; merged.receiveShadow = list[0].receiveShadow; root.add(merged);
      for (const o of list) { o.removeFromParent(); o.geometry.dispose(); }
      geos.forEach(g => g.dispose());
    }
  }
  let built = false;
  function build(t) {
    if (built) return false;
    for (const p of pieces) { const k = easeOut(clamp01((t - p.start) / BUILD_MS)); p.plane.constant = k >= 1 ? 1e6 : k * (p.top + 40); }
    plain.material.opacity = 1 - clamp01((t - buildEnd + 500) / 600);
    if (t >= buildEnd + 100) {
      built = true; plain.visible = false;
      // Each part goes back to its shared material, so parts that look alike draw with one set of settings. A lamp that
      // has already lit keeps the lens it switched to.
      for (const p of pieces) p.g.traverse(o => { const b = o.userData.built; if (!b) return; delete o.userData.built; if (o.material === b[1]) o.material = b[0]; b[1].dispose(); });
      for (const p of pieces) if (p.g !== lineGroup) freeze(p.g);
    }
    return true;
  }

  // Keep the right side clear even before a card opens. The hero and older
  // station-free shots retain their original composition.
  const view = (t, az, el, d, dy = 0, dx = 0) => ({ t, az, el, d, dy, dx });
  const lineAt = toWorld(new THREE.Vector3(m.middle.x + 22, 34, 40));
  const VIEWS = {
    floor: interactive && row ? view([-1700, 0, -1700], -20, 48, 66500, 40, 430) : view([-1700, 0, -1700], -22, 42, 50000, 60),
    line: view(lineAt.toArray(), -18, 35, 2550 * LINE_SCALE, -175, 390),
    controller: view([CAB.x + 200, 1150, CAB.z + 200], -20, 16, 8000, -65, 350),
  };
  for (const mach of machines) {
    const w = mach.group.localToWorld(new THREE.Vector3(mach.look.x, mach.look.y ?? 900, mach.look.z));
    VIEWS[mach.program] = view(w.toArray(), mach.look.az ?? -22, mach.look.el ?? 30, mach.look.d * 1.35, -60, 365);
  }
  for (const { program, group, look } of stations) {
    const at = group.localToWorld(new THREE.Vector3(look.x, look.y, look.z));
    VIEWS[program] = view(at.toArray(), look.az, look.el, look.d, -52, 408);
  }
  // On tall screens the camera fits the width. Keep the embedded poster composition.
  let tall = false;
  const viewFor = v => {
    const base = VIEWS[v];
    if (!tall) return base;
    if (v === 'floor' && !interactive) return view([-1800, 0, -1400], 78, 56, 37000);
    // Portrait cards sit below the equipment. Fit the face between the controls and the sheet.
    const top = Math.max(cssH * 0.1, 70 + cssW * 0.085), bottom = 0.42 * cssH;
    const dy = (cssH - top - bottom) / 2 * FRAME_W / cssW;
    const ratio = cssW / (bottom - top);
    if (v === 'floor') return view(base.t, -20, 46, Math.min(98000, Math.max(45000, 26000 * ratio)), dy);
    const scale = equipment.get(v)?.record ? Math.max(0.56, 0.4 * ratio) : Math.max(0.8, 0.52 * ratio);
    return { ...base, d: base.d * scale, dx: 0, dy };
  };
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 400, 120000);
  let current = 'floor', cam = structuredClone(VIEWS.floor), camFrom = cam, camK = 1, camMs = CAMERA_MS;
  let w = 0, h = 0, cssW = 0, cssH = 0, full = [FRAME_W, FRAME_H], dirty = true, pixels = 1;
  // Crop the whole-floor view around the line and the front row. Keep the light's subpixel offsets
  // in output pixels, including when the renderer lowers its resolution.
  const shift = (dx, dy) => {
    const hero = heroFrame && current === 'floor', zoom = hero ? 1.25 : 1;
    const width = full[0] / zoom, height = full[1] / zoom;
    // The line projects 170 units right of the room centre in the original 1920-wide view.
    const left = hero ? full[0] / 2 + 170 - width * 0.62 : cam.dx;
    const top = (full[1] - height) / 2 + cam.dy + (hero ? 32 : 0);
    camera.setViewOffset(full[0], full[1], left + dx * width / w, top + dy * height / h, width, height);
  };
  function aimCamera(dt) {
    const moving = camK < 1;
    if (moving) {
      camK = Math.min(1, camK + dt / camMs); const k = easeInOut(camK), b = viewFor(current);
      cam = { t: camFrom.t.map((v, i) => mix(v, b.t[i], k)) };
      // Distance changes by ratio, so a long pull back doesn't rush the close end
      cam.d = camFrom.d * (b.d / camFrom.d) ** k;
      for (const p of ['az', 'el', 'dy', 'dx']) cam[p] = mix(camFrom[p], b[p], k);
    }
    const az = THREE.MathUtils.degToRad(cam.az), el = THREE.MathUtils.degToRad(cam.el), [x, y, z] = cam.t;
    camera.position.set(x + cam.d * Math.cos(el) * Math.sin(az), y + cam.d * Math.sin(el), z + cam.d * Math.cos(el) * Math.cos(az)); camera.lookAt(x, y, z);
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * full[1] / FRAME_H));
    shift(0, 0); camera.updateMatrixWorld();
    return moving;
  }
  function resize() {
    if (innerWidth === cssW && innerHeight === cssH && !resize.again) return;
    cssW = innerWidth; cssH = innerHeight; resize.again = false;
    const portrait = !heroFrame && cssH > cssW;
    if (tall !== portrait || (portrait && camK >= 1)) { tall = portrait; cam = structuredClone(viewFor(current)); camK = 1; }
    full = cssW / cssH > FRAME_W / FRAME_H ? [FRAME_H * cssW / cssH, FRAME_H] : [FRAME_W, FRAME_W * cssH / cssW];
    const k = Math.min(devicePixelRatio || 1, Math.sqrt(MAX_PIXELS * pixels / (cssW * cssH))); w = Math.max(1, Math.round(cssW * k)); h = Math.max(1, Math.round(cssH * k));
    renderer.setSize(w, h, false); light.resize(w, h); dirty = true;
  }

  const lineAnchors = { ...Object.fromEntries(Object.entries(m.anchors).map(([k, v]) => [k, v])), line: new THREE.Vector3(m.middle.x, 260, -40), controller: null };
  const controllerAnchor = new THREE.Vector3(CAB.x, 2350, CAB.z + 200);
  const v3 = new THREE.Vector3();
  let raycaster;
  function pick(x, y) {
    if (!cssW || !cssH) return null;
    raycaster ??= new THREE.Raycaster();
    raycaster.setFromCamera({ x: 2 * x / cssW - 1, y: 1 - 2 * y / cssH }, camera);
    const { ray } = raycaster;
    let nearest = Infinity, hit = null;
    for (const [id, box] of bounds) {
      if (!ray.intersectBox(box, v3)) continue;
      const distance = ray.origin.distanceToSquared(v3);
      if (distance < nearest) { nearest = distance; hit = id; }
    }
    return hit;
  }
  let outlineKey = '';
  return {
    renderer, light, machines, stations, views: Object.keys(VIEWS), buildEnd, pick, select,
    get view() { return current; },
    get settled() { return camK >= 1; },
    setView(v, ms = CAMERA_MS) {
      if (v === current || !VIEWS[v]) return;
      current = v; camFrom = cam; camK = 0; camMs = ms;
      // A wider viewport or a short card can expose part of the next board.
      for (const { program, panel } of stations) panel.visible = !equipment.get(v)?.record || program === v;
      if (reduced || ms <= 0) { cam = structuredClone(viewFor(v)); camK = 1; }
      dirty = true;
    },
    clear() { line.clear(); dirty = true; },
    // hero: conveyor 1's feed view or null. look: outline colour and miss from its words. t: ms since the start.
    draw(hero, look, t, dt) {
      resize();
      let moved = dirty, whole = true; dirty = false;
      moved = build(t) || moved;
      // Lamps change material when they light, which would drop the build-up's cut: nothing runs until the floor stands
      const standing = t >= buildEnd;
      if (hero && standing) {
        moved = line.update(hero, look, dt) || moved;
        const k = String(look.outline);
        if (k !== outlineKey) { outlineKey = k; outline.visible = !!look.outline; if (look.outline) baked.paint(outline.material, look.outline); moved = true; }
        const d = hero.doc, safe = d.supervisor.state === 'SAFE_STATE' || d.plc.state === 'FAULT';
        moved = cabRun(d.plc.state === 'RUNNING' && !safe) || moved; moved = cabSafe(safe) || moved; moved = drawScreen(d) || moved;
      }
      if (standing) for (const mach of machines) { const scan = mach.replay.scanAt(t); moved = mach.update(mach.replay.atScan(scan), dt, scan) || moved; }
      if (standing && desk) moved = desk.update(t) || moved;
      if (aimCamera(dt)) moved = true;
      if (moved) light.moving(camera, shift, whole ? null : null); else light.still(camera, shift);
      shift(0, 0);
      return moved;
    },
    // Project a conveyor part, controller, machine or station. The hero points to the feet of the front row.
    place(part, atFoot = false) {
      const mach = equipment.get(part);
      if (mach) {
        if (atFoot) v3.set(0, 0, 340);
        else v3.copy(mach.anchor);
        v3.applyMatrix4(mach.group.matrixWorld);
      } else if (part === 'controller') v3.copy(controllerAnchor);
      else v3.copy(lineAnchors[part]).applyMatrix4(lineGroup.matrixWorld);
      const p = v3.project(camera);
      return { x: (p.x + 1) / 2 * cssW, y: (1 - p.y) / 2 * cssH, behind: p.z > 1 };
    },
    invalidate() { dirty = true; },
    // A slower graphics chip draws fewer pixels rather than fewer frames: share of the full count, 0.6 to 1
    get pixels() { return pixels; },
    set pixels(k) { k = Math.min(1, Math.max(0.6, k)); if (k === pixels) return; pixels = k; resize.again = true; dirty = true; },
  };
}
