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
  put(turned(40, 40, 6), M.cameraLens, 1050, 1650, 0);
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
    name: 'Sorting conveyor', program: 'sorting', drawn: 'Belt and pusher motion is animated. The program only switches them on and off.',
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
  put(lathe([[0, 0], [60, 0], [60, 60], [260, 420], [260, 720], [240, 740], [0, 740]], 40), M.stainless, FX, 1500, 0);
  put(turned(70, 260, 8), M.dark, FX, 1380, 0); put(rod(22, 330, 16), M.steel, FX, 1110, 0);
  put(cable([[FX + 60, 1420, 40], [FX + 220, 1480, 160], [FX + 300, 1700, W / 2 + 150]], 8), M.rubber);
  const fill = lamp(G, T.lamp, FX, 1400, 72, { r: 20 });
  const product = photoEye(G, 700, top + 40, W / 2 + 70);
  // Camera and fill-level sensor before the pusher
  put(block(70, 1500, 70, 6), M.frame, 2150, 750, -(W / 2 + 200)); kit.foot(2150, -(W / 2 + 200));
  put(block(70, 70, W / 2 + 230, 6), M.frame, 2150, 1470, -(W / 2 + 200) / 2 - 20); put(block(170, 150, 200, 12, 3), M.dark, 2150, 1360, 0);
  put(turned(36, 40, 6), M.cameraLens, 2150, 1270, 0);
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
    name: 'Box packaging', program: 'packaging', drawn: 'Belt and pusher motion is animated. The program only switches them on and off.',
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
  // Position at every scan of the window, worked out once from the replay: the time the motor outputs were on, at the
  // top or the bottom only while the test reports that limit switch, and short of both limits in between. The lamps the
  // program lights from those switches then always agree with the drawing.
  const pos = new Float32Array(replay.scans), AJAR = 0.06;
  for (let i = 0, p = 0; i < replay.scans; i++) {
    const s = replay.atScan(i);
    p += ((s('motor_up') ? 1 : 0) - (s('motor_down') ? 1 : 0)) * replay.scan_ms / FULL_MS;
    p = s('top_limit') ? 1 : s('bottom_limit') ? 0 : Math.min(1 - AJAR, Math.max(AJAR, p));
    pos[i] = p;
  }
  // Frame, guides and the box the curtain rolls into
  for (const s of [-1, 1]) { put(block(160, H + 200, 220, 6), M.sheet, s * (W / 2 + 80), (H + 200) / 2, 60); put(block(60, H, 120, 4), M.dark, s * (W / 2 + 10), H / 2, 40); }
  put(block(W + 520, 620, 560, 14, 3), M.door, 0, H + 330, 220);
  put(turned(170, 260, 14), M.drive, W / 2 + 430, H + 330, 220, 0, 0, QUARTER);
  put(block(260, 300, 300, 14, 3), M.drive, W / 2 + 330, H + 330, 360);
  put(cable([[W / 2 + 330, H + 180, 420], [W / 2 + 360, H - 200, 300], [W / 2 + 900, H - 400, 120], [W / 2 + 1050, 1700, 50]], 12), M.rubber);
  const curtain = kit.moves(kit.group(G, 0, 0, 40, () => {
    for (let y = 60; y < H; y += 110) put(block(W, 96, 34, 10), M.door, 0, y, 0);
    put(block(W + 20, 60, 70, 8), M.dark, 0, 30, 0);
  }));
  // Controls beside the door: Open, Close and Stop, and the three lamps the program sets
  const PX = W / 2 + 1050;
  put(block(560, 900, 140, 14, 3), M.cabinet, PX, 1500, 70);
  const lamps = [['open_lamp', 'Open'], ['shut_lamp', 'Shut'], ['ajar_lamp', 'Ajar']].map(([n, word], i) => {
    kit.print(G, word, 150, 50, PX - 170 + i * 170, 1690, 142); return [lamp(G, T.lamp, PX - 170 + i * 170, 1800, 140, { r: 34 }), n];
  });
  const buttons = [['open_pb', 'Open', T.lamp], ['close_pb', 'Close', T.lamp], ['stob_pb', 'Stop', T.band]].map(([n, word, c], i) => {
    kit.print(G, word, 150, 50, PX - 170 + i * 170, 1290, 142); return [button(G, c, PX - 170 + i * 170, 1400, 140, { r: 30 }), n];
  });
  flush(G);
  let shown = -1;
  return {
    name: 'Roll-up door', program: 'garage', drawn: 'Door travel is animated. The program switches the motor, and its recorded test sets the limit switches.',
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
  put(rod(55, 3000, 24), M.sheet, 0, 1500, 0); put(lathe([[0, 0], [160, 0], [160, 20], [70, 60], [0, 60]], 24), M.dark, 0, 0, 0);
  // Aisle head, facing the vehicles that come from the front
  put(block(300, 820, 220, 30, 3), M.housing, 0, 2700, 120); put(block(200, 30, 260, 8), M.housing, 0, 3120, 140);
  const heads = [['H1', T.alarm, 2950], ['H2', T.warn, 2700], ['H3', T.lamp, 2450]].map(([n, c, y]) => { put(block(240, 30, 130, 6), M.dark, 0, y + 105, 270); return [lamp(G, c, 0, y, 230, { r: 90 }), n]; });
  // Walk lamp and request button, facing the people waiting on the other side of the aisle
  put(block(220, 300, 220, 24, 3), M.housing, -170, 2050, 0);
  const walk = lamp(G, T.lamp, -280, 2050, 0, { r: 70, ry: -QUARTER });
  put(block(160, 240, 140, 16, 3), M.cabinet, -130, 1150, 0);
  const ask = button(G, T.band, -130, 1150, 70, { r: 30 });
  flush(G);
  return {
    name: 'Crossing light', program: 'semaforo',
    anchor: new THREE.Vector3(0, 3500, 0), look: { x: 200, z: 300, d: 8000, y: 1900, az: -52, el: 22 },
    update(sig) { let moved = false; for (const [set, n] of [...heads, [walk, 'H4'], [ask, 'S1']]) moved = set(sig(n)) || moved; return moved; },
    values: sig => [['Aisle light', sig('H1') ? 'Red' : sig('H2') ? 'Yellow' : sig('H3') ? 'Green' : 'Dark'], ['Walk lamp', on(sig('H4'))]],
  };
}

// Pump pair on one skid: the program starts motor 1, then motor 2 ten seconds later. A motor's coupling turns while its
// output is on, at a drawn speed, and its lamp is lit.
export function pumpPair(kit, T, G) {
  const { M, put, lamp, button, flush, foot, station } = kit;
  put(block(2700, 140, 1700, 10), M.dark, 0, 70, 0);
  const couplings = [];
  [-420, 420].forEach((z, i) => {
    // Motor with its fan cover, a guarded coupling, then the pump body and its pipes
    put(turned(190, 640, 12), M.drive, -620, 420, z, 0, 0, QUARTER); put(turned(170, 90, 10), M.dark, -980, 420, z, 0, 0, QUARTER);
    for (let k = 0; k < 7; k++) put(block(560, 14, 30, 4), M.drive, -620, 420 + 190 * Math.cos(k * Math.PI / 6 - QUARTER), z + 190 * Math.sin(k * Math.PI / 6 - QUARTER));
    put(block(560, 260, 300, 10), M.drive, -620, 250, z); put(block(260, 170, 150, 10), M.dark, -620, 620, z + 60);
    couplings.push(kit.moves(kit.group(G, -140, 420, z, () => { put(turned(120, 140, 10), M.steel, 0, 0, 0, 0, 0, QUARTER); put(block(150, 40, 60, 6), M.dark, 0, 110, 0); })));
    put(block(260, 300, 30, 6), M.sheet, -140, 420, z - 160); put(block(260, 30, 300, 6), M.sheet, -140, 580, z);
    put(turned(300, 230, 20), M.drive, 300, 420, z, 0, 0, QUARTER); put(turned(160, 200, 14), M.drive, 480, 420, z, 0, 0, QUARTER);
    put(rod(90, 900, 24), M.steel, 300, 1000, z); put(rod(90, 500, 24), M.steel, 820, 420, z, 0, 0, QUARTER);
    put(turned(130, 40, 8), M.steel, 300, 1450, z); put(turned(130, 40, 8), M.steel, 1070, 420, z, 0, 0, QUARTER);
    put(block(400, 180, 400, 10), M.drive, 300, 160, z);
  });
  put(rod(110, 1000, 24), M.steel, 300, 1500, 0, QUARTER); put(rod(110, 1000, 24), M.steel, 1120, 420, 0, QUARTER);
  // Lamps for both motors and the start button the test presses
  const st = station(-1250, 700, { w: 360 });
  const run1 = lamp(G, T.lamp, ...st.at(-90, 60), { r: 26 }), run2 = lamp(G, T.lamp, ...st.at(70, 60), { r: 26 });
  const start = button(G, T.band, ...st.at(-10, -50));
  flush(G);
  kit.print(G, 'Motor 1', 130, 44, ...st.at(-90, 115).slice(0, 2), 700 + 70); kit.print(G, 'Motor 2', 130, 44, -1250 + 70, 1150 + 115, 770);
  let spin = [0, 0];
  return {
    name: 'Pump pair', program: 'startup', drawn: 'Coupling speed is animated. The program only switches each motor on and off.',
    anchor: new THREE.Vector3(0, 1800, 0), look: { x: 0, z: 300, d: 8500, y: 700 },
    update(sig, dt) {
      let moved = false;
      ['Motor_1', 'Motor_2'].forEach((n, i) => { if (sig(n)) { spin[i] += dt * 0.012; couplings[i].rotation.x = spin[i]; moved = true; } });
      for (const [set, n] of [[run1, 'Motor_1'], [run2, 'Motor_2'], [start, 'Start_Sequence']]) moved = set(sig(n)) || moved;
      return moved;
    },
    values: sig => [['Motor 1', on(sig('Motor_1'))], ['Motor 2', on(sig('Motor_2'))]],
  };
}

// Belt with a start warning: the program sounds the horn and lights the warning beacon before the belt may start, then
// lights the run lamp with the motor. The warning timer is one of its outputs.
export function warningBelt(kit, T, G) {
  const { M, put, lamp, button, conveyor, station, flush, foot } = kit;
  const W = 460, LEN = 3200;
  const g = sub(G, 0, 0), belt = conveyor(g, LEN, { w: W, motorSide: -1 }); flush(g);
  // Stack light on a post at the far end: run lamp below, warning beacon above, the horn beside it
  const SX = LEN + 260, SZ = -(W / 2 + 140);
  put(rod(30, 2000, 16), M.frame, SX, 1000, SZ); foot(SX, SZ, 40);
  put(block(150, 420, 150, 12, 3), M.dark, SX, 2150, SZ);
  const run = lamp(G, T.lamp, SX, 2060, SZ + 75, { r: 56 }), warn = lamp(G, T.warn, SX, 2250, SZ + 75, { r: 56 });
  put(lathe([[0, 0], [40, 0], [40, 40], [110, 180], [0, 180]], 32), M.dark, SX + 160, 2250, SZ, 0, 0, -QUARTER);
  const st = station(-500, 520, { w: 360 });
  const startB = button(G, T.lamp, ...st.at(-90, -40)), stopB = button(G, T.band, ...st.at(10, -40));
  const permit = lamp(G, T.lamp, ...st.at(-40, 70), { r: 22 });
  flush(G);
  return {
    name: 'Belt with start warning', program: 'conveyor', drawn: 'Belt speed is animated. The program only switches the motor on and off.',
    anchor: new THREE.Vector3(LEN / 2, 1000, 0), look: { x: LEN / 2 + 300, z: 300, d: 9000 },
    update(sig, dt) {
      let moved = belt.run(sig('Motor'), dt);
      for (const [set, n] of [[run, 'Run_Lamp'], [warn, 'Warning_Horn'], [permit, 'Run_Permit'], [startB, 'CMD_Start'], [stopB, 'CMD_Stop']]) moved = set(sig(n)) || moved;
      return moved;
    },
    values: sig => [['Belt motor', on(sig('Motor'))], ['Warning horn', on(sig('Warning_Horn'))], ['Warning time', `${(sig('Warning_ET_ms') / 1000).toFixed(1)} s`], ['Run permit', on(sig('Run_Permit'))]],
  };
}

// The four programs below are too short or too sparse to move a machine: their machines stand still and only the lamps
// their outputs drive light up. The card shows each output over the whole recording.

// Tank with its fill pump. The program runs the pump between two levels and passes the level reading on.
export function tankUnit(kit, T, G) {
  const { M, put, lamp, flush, foot } = kit;
  put(lathe([[0, 0], [650, 0], [650, 2300], [600, 2420], [300, 2520], [0, 2540]], 48), M.stainless, 0, 300, 0);
  for (let k = 0; k < 4; k++) { const a = k * QUARTER + QUARTER / 2; put(block(90, 400, 90, 8), M.frame, 560 * Math.cos(a), 200, 560 * Math.sin(a)); foot(560 * Math.cos(a), 560 * Math.sin(a), 40); }
  for (const y of [900, 1700, 2500]) put(turned(662, 30, 6, 48), M.steel, 0, y, 0);
  put(rod(60, 1600, 20), M.steel, 900, 800, 0, 0, 0, 0); put(rod(60, 900, 20), M.steel, 450, 2700, 0, 0, 0, QUARTER);
  put(turned(240, 260, 16), M.drive, 900, 300, 500, QUARTER); put(block(300, 120, 700, 8), M.dark, 900, 60, 400);
  put(rod(60, 600, 20), M.steel, 900, 300, 0, QUARTER);
  put(block(500, 600, 140, 12, 3), M.cabinet, -900, 1400, 400); put(rod(30, 1100, 12), M.frame, -900, 550, 400);
  const pump = lamp(G, T.lamp, -900, 1480, 470, { r: 34 });
  flush(G);
  kit.print(G, 'Pump', 200, 50, -900, 1360, 472);
  return {
    name: 'Tank', program: 'tank', trend: [['Pump', 'pump_out', 'bit'], ['Level, raw value', 'level_hmi', 'num', [0, 200]]],
    anchor: new THREE.Vector3(0, 3200, 0), look: { x: 0, z: 300, d: 8000, y: 1400 },
    update(sig) { return pump(sig('pump_out')); },
    values: sig => { const v = sig('level_hmi'); return [['Pump', on(sig('pump_out'))], ['Level, raw value', v > 200 ? `${v}, from a test value out of range` : String(v)]]; },
  };
}

// Inspection station on a short bench: a camera over it, and the pass and fail lamps the program sets
export function inspectionUnit(kit, T, G) {
  const { M, put, lamp, flush, foot } = kit;
  put(block(1600, 60, 600, 8), M.body, 0, 820, 0);
  for (const x of [-720, 720]) for (const z of [-240, 240]) { put(block(60, 790, 60, 6), M.frame, x, 395, z); foot(x, z, 30); }
  for (const s of [-1, 1]) put(block(80, 1200, 80, 6), M.frame, 0 + s * 0, 1400, s * 380);
  put(block(80, 80, 840, 6), M.frame, 0, 2000, 0); put(block(200, 170, 220, 12, 3), M.dark, 0, 1880, 0); put(turned(40, 40, 6), M.cameraLens, 0, 1780, 0);
  put(block(200, 40, 260, 6), M.sheet, 300, 870, 0);
  put(rod(30, 1400, 12), M.frame, 900, 700, 0); put(block(150, 340, 150, 12, 3), M.dark, 900, 1500, 0);
  const pass = lamp(G, T.lamp, 900, 1580, 75, { r: 44 }), fail = lamp(G, T.alarm, 900, 1420, 75, { r: 44 });
  flush(G);
  kit.print(G, 'Pass', 140, 46, 1090, 1580, 76); kit.print(G, 'Fail', 140, 46, 1090, 1420, 76);
  return {
    name: 'Inspection station', program: 'inspection', trend: [['Pass lamp', 'green_out', 'bit'], ['Fail lamp', 'red_out', 'bit']],
    anchor: new THREE.Vector3(0, 2300, 0), look: { x: 600, z: 300, d: 6200, y: 1300 },
    update(sig) { let moved = pass(sig('green_out')); return fail(sig('red_out')) || moved; },
    values: sig => [['Pass lamp', on(sig('green_out'))], ['Fail lamp', on(sig('red_out'))]],
  };
}

// Centrifuge: a drum under a lid on a base, and the status lamp the program sets
export function centrifugeUnit(kit, T, G) {
  const { M, put, lamp, flush } = kit;
  put(block(1500, 700, 1500, 30, 4), M.body, 0, 350, 0);
  put(turned(620, 300, 20, 48), M.stainless, 0, 850, 0); put(lathe([[0, 0], [640, 0], [640, 40], [500, 160], [0, 190]], 48), M.stainless, 0, 1000, 0);
  put(rod(30, 120, 12), M.dark, 0, 1250, 0);
  put(block(420, 360, 60, 10, 3), M.dark, 0, 480, 760);
  const status = lamp(G, T.lamp, -100, 520, 790, { r: 32 });
  flush(G);
  kit.print(G, 'Status', 160, 46, 100, 520, 792);
  return {
    name: 'Centrifuge', program: 'centrifuge', trend: [['Status lamp', 'bCentrifugeStatus', 'bit'], ['Setpoint (test)', 'iSetpoint', 'num', [0, 2000]]],
    anchor: new THREE.Vector3(0, 1700, 0), look: { x: 0, z: 400, d: 7500, y: 800 },
    update(sig) { return status(sig('bCentrifugeStatus')); },
    values: sig => [['Status lamp', on(sig('bCentrifugeStatus'))], ['Speed setpoint from the test', String(sig('iSetpoint'))]],
  };
}

// Goods lift against the wall: the car is not drawn. The program publishes calls, the floor, moving and fault lamps.
export function liftPanel(kit, T, G) {
  const { M, put, lamp, flush } = kit;
  const W = 2200, D = 1800, H = 4400;
  for (const x of [-W / 2, W / 2]) for (const z of [-D, 0]) put(block(120, H, 120, 6), M.column, x, H / 2, z);
  for (const y of [40, 2300, H - 40]) { put(block(W, 80, 80, 6), M.column, 0, y, 0); put(block(80, 80, D, 6), M.column, -W / 2, y, -D / 2); put(block(80, 80, D, 6), M.column, W / 2, y, -D / 2); }
  for (const x of [-W / 2, W / 2]) put(block(20, H - 100, D - 120, 4), M.sheet, x, H / 2, -D / 2);
  put(block(W - 120, 2200, 30, 6), M.sheet, 0, 3400, 0);
  for (const s of [-1, 1]) put(block(W / 2 - 80, 2180, 40, 6), M.sheet, s * (W / 4 - 20), 1130, 10);
  put(block(10, 2180, 46, 2), M.dark, 0, 1130, 12);
  // Call and indicator panel beside the doors
  const PX = W / 2 + 420;
  put(block(560, 1000, 120, 12, 3), M.cabinet, PX, 1500, 40);
  const calls = [1, 2, 3].map((n, i) => { kit.print(G, String(n), 60, 50, PX - 230, 1750 - i * 160, 102); return lamp(G, T.warn, PX - 150, 1750 - i * 160, 100, { r: 26 }); });
  const floors = [1, 2, 3].map((n, i) => lamp(G, T.info, PX + 20, 1750 - i * 160, 100, { r: 26 }));
  const moving = lamp(G, T.lamp, PX + 190, 1750, 100, { r: 26 }), fault = lamp(G, T.alarm, PX + 190, 1590, 100, { r: 26 }), off = lamp(G, T.alarm, PX + 190, 1430, 100, { r: 26 });
  flush(G);
  kit.print(G, 'Call', 120, 44, PX - 170, 1900, 102); kit.print(G, 'Floor', 120, 44, PX + 20, 1900, 102);
  kit.print(G, 'Moving', 140, 40, PX + 190, 1830, 102); kit.print(G, 'Fault', 140, 40, PX + 190, 1670, 102); kit.print(G, 'Disabled', 140, 40, PX + 190, 1510, 102);
  return {
    name: 'Goods lift', program: 'elevator',
    trend: [['Call floor 1', 'CALL_FLOOR_1', 'bit'], ['Call floor 2', 'CALL_FLOOR_2', 'bit'], ['Call floor 3', 'CALL_FLOOR_3', 'bit'], ['Disabled', 'ELEVATOR_DISABLE', 'bit'], ['Moving', 'PUB_ELEVATOR_MOVING', 'bit'], ['Fault', 'PUB_ELEVATOR_FAULT', 'bit'], ['Floor shown', 'PUB_CURRENT_FLOOR', 'num', [0, 3]]],
    anchor: new THREE.Vector3(0, H * 0.62, 0), look: { x: 1300, z: 300, d: 8000, y: 1700, az: -55 },
    update(sig) {
      let moved = false; const f = sig('PUB_CURRENT_FLOOR');
      calls.forEach((set, i) => { moved = set(sig(`CALL_FLOOR_${i + 1}`)) || moved; });
      floors.forEach((set, i) => { moved = set(f === i + 1) || moved; });
      for (const [set, n] of [[moving, 'PUB_ELEVATOR_MOVING'], [fault, 'PUB_ELEVATOR_FAULT'], [off, 'ELEVATOR_DISABLE']]) moved = set(sig(n)) || moved;
      return moved;
    },
    values: sig => {
      const c = [1, 2, 3].filter(n => sig(`CALL_FLOOR_${n}`));
      return [['Calls lit', c.length ? c.join(' and ') : 'None'], ['Floor shown', sig('PUB_CURRENT_FLOOR') ? String(sig('PUB_CURRENT_FLOOR')) : 'None'], ['Moving', on(sig('PUB_ELEVATOR_MOVING'))], ['Fault', on(sig('PUB_ELEVATOR_FAULT'))]];
    },
  };
}
