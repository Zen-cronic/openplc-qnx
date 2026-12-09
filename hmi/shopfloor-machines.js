// Floor view: the machines run by other people's OpenPLC programs. Units are millimetres, y is up.
//
// Each machine moves only from one program's replay (shopfloor-replay.js): the outputs that program set on QNX, scan by
// scan, and the inputs its test gave it. A lamp is lit while its output is on, a belt moves while its motor output is on,
// a pusher is out while its output is on, a button is down while the test holds it. The belt speed, the door's travel
// time and the 150 ms a pusher takes are drawing choices: the programs only switch outputs on and off.
import * as THREE from 'three';
import { block, rod, lathe, turned, cable, QUARTER } from './shopfloor-kit.js';

const sub = (parent, x, z, ry = 0) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g); return g; };
const on = v => v ? 'On' : 'Off';

// Sorting conveyor: three belts on one start and stop, a timed reject pusher, a fault lamp
export function sortingLine(kit, T, G) {
  const { M, put, lamp, button, conveyor, photoEye, pusher, station, flush } = kit;
  const W = 460, LEN = 1800, GAP = 40, belts = [];
  for (let i = 0; i < 3; i++) { const g = sub(G, i * (LEN + GAP), 0); belts.push(conveyor(g, LEN, { w: W, motorSide: -1 })); flush(g); }
  const top = belts[0].top;
  const entry = photoEye(G, 160, top + 40, W / 2 + 70), exit = photoEye(G, 3 * LEN + 2 * GAP - 160, top + 40, W / 2 + 70);
  // Vision camera on an arm over belt 1. Its light shows the reject result the test sends it.
  put(block(80, 1900, 80, 6), M.frame, 1050, 950, -(W / 2 + 260)); kit.foot(1050, -(W / 2 + 260));
  put(block(80, 80, W + 300, 6), M.frame, 1050, 1860, -130); put(block(180, 160, 220, 12, 3), M.dark, 1050, 1740, 0);
  put(turned(40, 40, 6), M.glass, 1050, 1650, 0);
  const vision = lamp(G, T.warn, 1050, 1740, 112, { r: 12 });
  // Reject pusher at belt 2, from the far side, into a bin on the near side
  const PX = LEN + GAP + 900;
  const push = pusher(G, PX, top + 80, -(W / 2 + 40), W + 60);
  const BZ = W / 2 + 330;
  put(block(560, 24, 480, 4), M.sheet, PX, 340, BZ);
  for (const s of [-1, 1]) { put(block(24, 380, 480, 4), M.sheet, PX + s * 268, 520, BZ); put(block(560, 380, 24, 4), M.sheet, PX, 520, BZ + s * 228); }
  for (const dx of [-240, 240]) for (const dz of [-200, 200]) { put(block(40, 300, 40, 4), M.frame, PX + dx, 180, BZ + dz); kit.foot(PX + dx, BZ + dz, 40); }
  kit.print(G, 'Rejects', 300, 70, PX, 560, BZ + 242);
  // Start, Stop and emergency stop, and the fault lamp, on a post at the infeed
  const st = station(-520, 560, { w: 360 });
  const start = button(G, T.lamp, ...st.at(-110, -40)), stop = button(G, T.band, ...st.at(-10, -40));
  put(turned(48, 10, 3), std2(kit, T.warn), ...st.at(100, -40), QUARTER);
  const estop = button(G, T.alarm, ...st.at(100, -40), { r: 26, mushroom: true });
  const fault = lamp(G, T.alarm, ...st.at(-60, 70), { r: 26 });
  flush(G);
  return {
    name: 'Sorting conveyor', program: 'sorting',
    anchor: new THREE.Vector3(LEN * 1.5, 2150, 0), look: { x: 2800, z: 0, d: 12500 },
    update(sig, dt) {
      let moved = false;
      ['CONV_MOTOR_1', 'CONV_MOTOR_2', 'CONV_MOTOR_3'].forEach((n, i) => { moved = belts[i].run(sig(n), dt) || moved; });
      moved = push(sig('REJECT_SOL'), dt) || moved;
      for (const [set, n] of [[fault, 'FAULT_LAMP'], [entry, 'ENTRY_SEN'], [exit, 'EXIT_SEN'], [vision, 'VISION_REJECT_FLAG'], [start, 'START_PB'], [stop, 'STOP_PB'], [estop, 'E_STOP']]) moved = set(sig(n)) || moved;
      return moved;
    },
    values: sig => [['Belts', on(sig('CONV_MOTOR_1'))], ['Reject pusher', sig('REJECT_SOL') ? 'Extended' : 'Retracted'], ['Fault lamp', on(sig('FAULT_LAMP'))]],
  };
}
const std2 = (kit, color) => kit.M.lens(color, false);

// Box packaging: belt 1 with a filler, a pusher onto belt 2
export function packagingLine(kit, T, G) {
  const { M, put, lamp, button, conveyor, photoEye, pusher, station, flush } = kit;
  const W = 420, LEN = 3200;
  const g1 = sub(G, 0, 0), belt1 = conveyor(g1, LEN, { w: W, motorSide: -1 }); flush(g1);
  const top = belt1.top;
  // Belt 2 leaves toward the near side, past the pusher
  const g2 = sub(G, 2700, W / 2 + 110, -QUARTER), belt2 = conveyor(g2, 2200, { w: W, motorSide: 1 }); flush(g2);
  // Filler: a hopper on a frame over belt 1, with the light that shows the filling output
  const FX = 1250;
  for (const dx of [-300, 300]) for (const s of [-1, 1]) { put(block(70, 2100, 70, 6), M.frame, FX + dx, 1050, s * (W / 2 + 150)); kit.foot(FX + dx, s * (W / 2 + 150)); }
  for (const s of [-1, 1]) put(block(670, 70, 70, 6), M.frame, FX, 2100, s * (W / 2 + 150));
  for (const dx of [-300, 300]) put(block(70, 70, W + 370, 6), M.frame, FX + dx, 2100, 0);
  put(lathe([[0, 0], [60, 0], [60, 60], [260, 420], [260, 720], [240, 740], [0, 740]], 40), M.sheet, FX, 1500, 0);
  put(turned(70, 260, 8), M.dark, FX, 1380, 0); put(rod(22, 330, 16), M.steel, FX, 1110, 0);
  put(cable([[FX + 60, 1420, 40], [FX + 220, 1480, 160], [FX + 300, 1700, W / 2 + 150]], 8), M.rubber);
  const fill = lamp(G, T.lamp, FX, 1400, 72, { r: 20 });
  const product = photoEye(G, 700, top + 40, W / 2 + 70);
  // Camera and fill-level sensor before the pusher
  put(block(70, 1500, 70, 6), M.frame, 2150, 750, -(W / 2 + 200)); kit.foot(2150, -(W / 2 + 200));
  put(block(70, 70, W / 2 + 230, 6), M.frame, 2150, 1470, -(W / 2 + 200) / 2 - 20); put(block(170, 150, 200, 12, 3), M.dark, 2150, 1360, 0);
  put(turned(36, 40, 6), M.glass, 2150, 1270, 0);
  const camera = lamp(G, T.warn, 2150, 1360, 102, { r: 11 });
  const level = photoEye(G, 2380, top + 40, W / 2 + 70);
  const push = pusher(G, 2700, top + 80, -(W / 2 + 40), W + 40, { plate: 300 });
  const st = station(-500, 520, { w: 360 });
  const start = button(G, T.lamp, ...st.at(-110, -40)), stop = button(G, T.band, ...st.at(-10, -40));
  put(turned(48, 10, 3), std2(kit, T.warn), ...st.at(100, -40), QUARTER);
  const estop = button(G, T.alarm, ...st.at(100, -40), { r: 26, mushroom: true });
  const led = lamp(G, T.lamp, ...st.at(-60, 70), { r: 26 });
  flush(G);
  return {
    name: 'Box packaging', program: 'packaging',
    anchor: new THREE.Vector3(FX, 2450, 0), look: { x: 1700, z: 700, d: 9400 },
    update(sig, dt) {
      let moved = belt1.run(sig('Motor_1'), dt);
      moved = belt2.run(sig('Motor_2'), dt) || moved;
      moved = push(sig('Linear_actuator'), dt) || moved;
      for (const [set, n] of [[fill, 'Filling_Process'], [led, 'LED'], [product, 'P_Sensor'], [camera, 'C_Sensor'], [level, 'Semi_Filled'], [start, 'Start_Button'], [stop, 'Stop_Button'], [estop, 'Emergency_Stop_Button']]) moved = set(sig(n)) || moved;
      return moved;
    },
    values: sig => [['Belt 1', on(sig('Motor_1'))], ['Filling', on(sig('Filling_Process'))], ['Pusher', sig('Linear_actuator') ? 'Extended' : 'Retracted'], ['Belt 2', on(sig('Motor_2'))]],
  };
}

// Roll-up door in the back wall: the motor outputs move it, its three lamps show where it is.
// The door's position is the time its motor outputs were on (full travel FULL_MS), held at the limit the test reports.
export function rollUpDoor(kit, T, G, replay) {
  const { M, put, lamp, button, flush } = kit;
  const W = 3600, H = 3800, FULL_MS = 1400;
  // Position at every scan of the window, worked out once from the replay
  const pos = new Float32Array(replay.scans);
  for (let i = 0, p = 0; i < replay.scans; i++) {
    const s = replay.atScan(i);
    p += ((s('motor_up') ? 1 : 0) - (s('motor_down') ? 1 : 0)) * replay.scan_ms / FULL_MS;
    p = Math.min(1, Math.max(0, p));
    if (s('bottom_limit')) p = 0;
    pos[i] = p;
  }
  // Frame, guides and the box the curtain rolls into
  for (const s of [-1, 1]) { put(block(160, H + 200, 220, 6), M.frame, s * (W / 2 + 80), (H + 200) / 2, 60); put(block(60, H, 120, 4), M.dark, s * (W / 2 + 10), H / 2, 40); }
  put(block(W + 520, 620, 560, 14, 3), M.body, 0, H + 330, 220);
  put(turned(170, 260, 14), M.drive, W / 2 + 430, H + 330, 220, 0, 0, QUARTER);
  put(block(260, 300, 300, 14, 3), M.drive, W / 2 + 330, H + 330, 360);
  put(cable([[W / 2 + 330, H + 180, 420], [W / 2 + 360, H - 200, 300], [W / 2 + 900, H - 400, 120], [W / 2 + 1050, 1700, 50]], 12), M.rubber);
  const curtain = kit.group(G, 0, 0, 40, () => {
    for (let y = 60; y < H; y += 110) put(block(W, 96, 34, 10), M.sheet, 0, y, 0);
    put(block(W + 20, 60, 70, 8), M.dark, 0, 30, 0);
  });
  // Controls beside the door: Open, Close and Stop, and the three lamps the program sets
  const PX = W / 2 + 1050;
  put(block(560, 900, 140, 14, 3), M.body, PX, 1500, 70);
  const lamps = [['open_lamp', 'Open'], ['shut_lamp', 'Shut'], ['ajar_lamp', 'Ajar']].map(([n, word], i) => {
    kit.print(G, word, 150, 50, PX - 170 + i * 170, 1690, 142); return [lamp(G, T.lamp, PX - 170 + i * 170, 1800, 140, { r: 34 }), n];
  });
  const buttons = [['open_pb', 'Open', T.lamp], ['close_pb', 'Close', T.lamp], ['stob_pb', 'Stop', T.band]].map(([n, word, c], i) => {
    kit.print(G, word, 150, 50, PX - 170 + i * 170, 1290, 142); return [button(G, c, PX - 170 + i * 170, 1400, 140, { r: 30 }), n];
  });
  flush(G);
  let shown = -1;
  return {
    name: 'Roll-up door', program: 'garage',
    anchor: new THREE.Vector3(-W / 2 - 300, 1500, 700), look: { x: 900, z: 1200, d: 13500, y: 1900 },
    update(sig, dt, scan) {
      let moved = false; const p = pos[scan];
      if (p !== shown) { shown = p; curtain.position.y = p * (H - 120); moved = true; }
      for (const [set, n] of [...lamps, ...buttons]) moved = set(sig(n)) || moved;
      return moved;
    },
    values: sig => [['Motor', sig('motor_up') ? 'Opening' : sig('motor_down') ? 'Closing' : 'Off'], ['Lit lamp', sig('open_lamp') ? 'Door open' : sig('shut_lamp') ? 'Door shut' : sig('ajar_lamp') ? 'Door ajar' : 'None']],
  };
}

// Traffic light where the walkway crosses the vehicle aisle: red, yellow and green for the aisle, a walk lamp and a
// request button for people crossing
export function crossingLight(kit, T, G) {
  const { M, put, lamp, button, flush } = kit;
  put(rod(55, 3000, 24), M.frame, 0, 1500, 0); put(lathe([[0, 0], [160, 0], [160, 20], [70, 60], [0, 60]], 24), M.dark, 0, 0, 0);
  // Aisle head, facing the vehicles that come from the front
  put(block(300, 820, 220, 30, 3), M.dark, 0, 2700, 120); put(block(200, 30, 260, 8), M.dark, 0, 3120, 140);
  const heads = [['H1', T.alarm, 2950], ['H2', T.warn, 2700], ['H3', T.lamp, 2450]].map(([n, c, y]) => { put(block(240, 30, 130, 6), M.dark, 0, y + 105, 270); return [lamp(G, c, 0, y, 230, { r: 90 }), n]; });
  // Walk lamp and request button, facing the people waiting on the other side of the aisle
  put(block(220, 300, 220, 24, 3), M.dark, -170, 2050, 0);
  const walk = lamp(G, T.lamp, -280, 2050, 0, { r: 70, ry: -QUARTER });
  put(block(160, 240, 140, 16, 3), M.body, -130, 1150, 0);
  const ask = button(G, T.band, -130, 1150, 70, { r: 30 });
  flush(G);
  return {
    name: 'Crossing light', program: 'semaforo',
    anchor: new THREE.Vector3(0, 3500, 0), look: { x: 200, z: 300, d: 8000, y: 1900, az: -52, el: 22 },
    update(sig) { let moved = false; for (const [set, n] of [...heads, [walk, 'H4'], [ask, 'S1']]) moved = set(sig(n)) || moved; return moved; },
    values: sig => [['Aisle light', sig('H1') ? 'Red' : sig('H2') ? 'Yellow' : sig('H3') ? 'Green' : 'Dark'], ['Walk lamp', on(sig('H4'))]],
  };
}
