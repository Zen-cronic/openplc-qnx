// Floor view: the front row of records and the machines run by other people's OpenPLC programs.
// Units are millimetres, y is up.
//
// Each program's machine moves from its replay (shopfloor-replay.js): the outputs that program set on QNX, scan by
// scan, and the inputs its test gave it. A lamp is lit while its output is on, a belt moves while its motor output is on,
// a pusher is out while its output is on, a button is down while the test holds it. The belt speed, the door's travel
// time and the 150 ms a pusher takes are drawing choices: the programs only switch outputs on and off.
import * as THREE from 'three';
import { textTexture } from './plant3d-machine.js';
import { block, rod, lathe, turned, cable, QUARTER } from './shopfloor-kit.js';

// Printed and drawn words go through tr(). Names, labels and values stay in English here: shopfloor.js and
// shopfloor-cards.js translate them where they are shown.
const { tr, num, on: french } = globalThis.HMI_I18N;

const sub = (parent, x, z, ry = 0) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g); return g; };
const on = v => v ? 'On' : 'Off';

// The four records at the open front. One canvas per face, in the same fonts as the plates.
const display = size => `700 ${size}px "Barlow Semi Condensed"`;
const text = (size, weight = 400) => `${weight} ${size}px "B612"`;
function face(parent, map, w, h, y, z) {
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  panel.position.set(0, y, z); parent.add(panel);
  // Aim straight along the normal at the depth of this face. The scene offsets
  // the projection to centre it in the space left of the card.
  return { panel, look: { x: 0, y, z, d: w * 3.24, az: 0, el: 4 } };
}

// Telescoping legs, a keyboard shelf and a monitor on a short arm. The duct ends at the cabinet plinth.
function operatorDesk(kit, T, G, record, texture, cab) {
  const { put, M, foot } = kit;
  for (const x of [-490, 490]) {
    for (const z of [-255, 255]) foot(x, z, 38);
    put(block(95, 54, 630), M.dark, x, 65, 0);
    put(block(100, 530, 114), M.body, x, 355, -60);
    put(block(76, 320, 86), M.frame, x, 780, -60);
    put(block(110, 32, 560), M.dark, x, 924, -25);
  }
  put(block(960, 100, 70), M.body, 0, 862, -190);
  put(block(1240, 52, 700, 8), M.sheet, 0, 966, 0);
  put(block(1220, 18, 16), M.dark, 0, 955, 348);
  put(block(530, 22, 190), M.dark, 0, 1003, 180);
  for (let i = 0; i < 5; i++) put(block(484, 7, 22, 2), M.frame, 0, 1016, 116 + i * 32);
  put(block(310, 22, 180), M.dark, 0, 1003, -186);
  put(block(76, 390, 66), M.frame, 0, 1200, -216);
  put(block(966, 670, 76, 9), M.dark, 0, 1410, -145);
  const end = cab.z - G.position.z + 250, ductX = cab.x - G.position.x - 480;
  // The long floor duct belongs to the row, outside the desk's selectable bounds.
  kit.group(G.parent, G.position.x, 0, G.position.z, () => {
    put(block(112, 36, -350 - end, 8), M.dark, ductX, 18, (end - 350) / 2);
  });
  put(cable([[90, 1240, -184], [80, 1010, -350], [-450, 905, -355], [-460, 430, -175], [ductX, 45, -270], [ductX, 22, -410]], 13), M.rubber);
  kit.flush(G);

  const { signals, start, steps, loop_ms, footer } = record;
  // The record gives the line in the replay sentence, the connection in its name and the transport in its description.
  const line = record.replay.match(/\b[A-Z]\w+ \d+\b/)?.[0];
  const connection = record.name.split(' ').slice(-2).join(' ');
  const transport = record.lines[0].match(/\b[A-Z]{3}\b/)?.[0];
  const title = line && transport ? `${line} ${connection} ${transport}` : record.name;
  const row = i => 100 + (i + 0.5) * 440 / signals.length;
  const map = texture(960, 640, (g, w, h) => {
    g.fillStyle = T.ink; g.fillRect(0, 0, w, h);
    g.fillStyle = T.band; g.fillRect(0, 0, w, 100); g.fillRect(0, 540, w, 100);
    g.textBaseline = 'middle'; g.fillStyle = T.onBand; g.font = display(60); g.fillText(tr(title), 38, 50, w - 76);
    g.font = text(51);
    signals.forEach(([, label], i) => g.fillText(tr(label), 126, row(i)));
    g.font = text(48, 700); g.fillText(tr(footer), 38, 590, w - 76);
  });
  const screen = face(G, map, 900, 600, 1410, -105);
  // Resolve the sparse changes once. Seeking or stepping past a loop boundary uses the same clock as the machines.
  let state = start;
  const frames = [[0, start]];
  for (const [ms, changes] of steps) { state = { ...state, ...changes }; frames.push([ms, state]); }
  const g = map.image.getContext('2d');
  let previous;
  function update(t) {
    const at = t % loop_ms, [, values] = frames.findLast(([ms]) => ms <= at);
    if (values === previous) return false;
    let changed = false;
    signals.forEach(([key], i) => {
      if (previous?.[key] === values[key]) return;
      const y = row(i);
      g.fillStyle = T.ink; g.fillRect(32, y - 34, 68, 68);
      g.beginPath(); g.arc(66, y, 24, 0, 2 * Math.PI);
      if (values[key] === 1) { g.fillStyle = T.lamp; g.fill(); }
      g.strokeStyle = T.onBand; g.lineWidth = 4; g.stroke(); changed = true;
    });
    previous = values;
    if (changed) map.needsUpdate = true;
    return changed;
  }
  update(0);
  return { ...screen, update, anchor: new THREE.Vector3(0, 1780, -145) };
}

// A bolted board between aluminium posts. The wider production board has a lower tie rail.
function board(kit, G, map, width, height, y, tie = false) {
  const { M, put, boltY, boltZ } = kit, top = y + height / 2 + 40;
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - 72);
    put(block(144, 36, 560), M.dark, x, 18, 0);
    for (const z of [-225, 225]) boltY(x, 36, z, 12);
    put(block(64, top - 36, 72), M.frame, x, (top + 36) / 2, -55);
    put(block(70, 16, 78), M.dark, x, top, -55);
    for (const edge of [-1, 1]) boltZ(x, y + edge * (height / 2 + 16), 22, 1, 9);
  }
  if (tie) put(block(width - 144, 50, 48), M.frame, 0, 300, -55);
  put(block(width + 68, height + 68, 44), tie ? M.dark : M.body, 0, y, 0);
  kit.flush(G);
  return { ...face(G, map, width, height, y, 24), anchor: new THREE.Vector3(0, top + 40, 0) };
}

function accessBoard(kit, T, G, record, texture) {
  const map = texture(1320, 930, (g, w, h) => {
    g.fillStyle = T.panel; g.fillRect(0, 0, w, h);
    g.fillStyle = T.band; g.fillRect(0, 0, w, 106);
    g.textBaseline = 'middle'; g.fillStyle = T.onBand; g.font = display(72); g.fillText(tr(record.name), 36, 52, w - 72);
    record.processes.forEach(([process, role, user], i) => {
      const y = 156 + i * 92;
      g.fillStyle = T.page; g.fillRect(36, y + 44, w - 72, 3);
      g.fillStyle = T.ink; g.font = text(48, 700); g.fillText(process, 36, y, 286);
      g.font = text(48); g.fillText(tr(role, 'role'), 350, y, 456); g.fillText(user, 850, y, 434);
    });
    g.fillStyle = T.page; g.fillRect(0, 476, w, 96);
    g.fillStyle = T.ink; g.font = text(50, 700); g.fillText(tr(record.checks), 36, 524, w - 72);
    const heading = record.lines.join(' ').match(/\brefused\b/i)?.[0];
    g.font = display(60);
    if (heading) g.fillText(tr(heading[0].toUpperCase() + heading.slice(1)), 36, 625);
    g.font = text(48);
    record.refused.forEach((item, i) => {
      const x = 56 + (i % 2) * 624, y = 704 + Math.floor(i / 2) * 82;
      g.strokeStyle = T.alarm; g.lineWidth = 9; g.beginPath();
      g.moveTo(x - 14, y - 14); g.lineTo(x + 14, y + 14);
      g.moveTo(x - 14, y + 14); g.lineTo(x + 14, y - 14); g.stroke();
      g.fillText(tr(item), x + 46, y, 550);
    });
  });
  return board(kit, G, map, 1320, 930, 1370);
}

// A strip of perforated chart paper held between the recorder's feed rollers.
function chartRecorder(kit, T, G, { events, unit }, texture) {
  const { M, put } = kit;
  put(block(1650, 120, 610), M.dark, 0, 60, 0);
  put(block(1740, 1010, 690, 10), M.cabinet, 0, 625, 0);
  put(block(1770, 44, 720), M.sheet, 0, 1152, 0);
  put(block(1660, 896, 24), M.dark, 0, 644, 352);
  for (const y of [246, 1042]) {
    put(rod(42, 1610), M.steel, 0, y, 390, 0, 0, QUARTER);
    for (const x of [-816, 816]) put(block(52, 126, 130, 8), M.body, x, y, 399);
  }
  kit.flush(G);
  const map = texture(1600, 760, (g, w, h) => {
    g.fillStyle = T.onBand; g.fillRect(0, 0, w, h);
    g.fillStyle = T.band;
    for (const x of [18, w - 30]) for (let y = 42; y < h; y += 46) g.fillRect(x, y, 12, 16);
    const axis = h / 2, end = Math.ceil(events.at(-2)[0] / 100) * 100;
    const stroke = (x, y, toX, toY) => { g.beginPath(); g.moveTo(x, y); g.lineTo(toX, toY); g.stroke(); };
    g.strokeStyle = T.ink; g.lineWidth = 6;
    stroke(64, axis, 1174, axis); stroke(1254, axis, w - 64, axis);
    for (const x of [1198, 1230]) stroke(x - 12, axis + 30, x + 12, axis - 30);
    // Alternate sides so even adjacent ticks have separate labels. The long idle interval is cut out.
    g.textBaseline = 'middle';
    const xs = events.map(([time], i) => i === events.length - 1 ? 1460 : 64 + time / end * 1110);
    // Two close ticks on the same side: the left label ends at its tick and the right one starts at its tick
    const near = (i, dir) => xs.some((x, j) => j >= 2 && j < xs.length - 1 && j !== i && j % 2 === i % 2 && (x - xs[i]) * dir > 0 && Math.abs(x - xs[i]) < 400);
    events.forEach(([time, label], i) => {
      const last = i === events.length - 1, x = xs[i], side = i % 2 ? 1 : -1;
      const middle = i >= 2 && !last, toRight = middle && near(i, 1), toLeft = middle && !toRight && near(i, -1);
      const tx = i < 2 ? 64 : last ? w - 64 : x;
      g.textAlign = i < 2 ? 'left' : last ? 'right' : 'center';
      g.strokeStyle = T.info; g.lineWidth = 7; stroke(x, axis - side * 12, x, axis + side * 68);
      g.fillStyle = T.info; g.font = display(76); g.fillText(`${num(time.toLocaleString('en-US'))} ${unit}`, tx, axis + side * 128);
      g.fillStyle = T.ink; g.font = text(50);
      const lx = toRight ? x + 90 : toLeft ? x - 90 : tx;
      if (toRight) g.textAlign = 'right'; else if (toLeft) g.textAlign = 'left';
      const lines = [''], max = i < 2 ? 476 : french ? 390 : 344;
      for (const word of tr(label).split(' ')) {
        const next = `${lines.at(-1)} ${word}`.trim();
        if (g.measureText(next).width > max) lines.push(word);
        else lines[lines.length - 1] = next;
      }
      lines.forEach((line, j) => g.fillText(line, lx, axis + side * 218 + (side > 0 ? j : j + 1 - lines.length) * 62));
    });
  });
  return { ...face(G, map, 1600, 760, 644, 407), anchor: new THREE.Vector3(0, 1230, 0) };
}

function productionBoard(kit, T, G, record, texture) {
  const map = texture(1400, 1000, (g, w, h) => {
    g.fillStyle = T.panel; g.fillRect(0, 0, w, h);
    g.fillStyle = T.band; g.fillRect(0, 0, w, 126); g.fillRect(0, 774, w, 226);
    g.textBaseline = 'middle'; g.fillStyle = T.onBand; g.font = display(84); g.fillText(tr(record.name), 42, 62, w - 84);
    g.font = text(56, 700); g.fillText(tr(record.status), 42, 842, w - 84);
    g.font = text(52); g.fillText(tr(record.at), 42, 938, w - 84);
    record.values.forEach(([label, value], i) => {
      const y = 207 + 162 * i;
      if (i) { g.fillStyle = T.page; g.fillRect(42, y - 82, w - 84, 4); }
      g.fillStyle = T.ink; g.textAlign = 'left'; g.font = text(54); g.fillText(tr(label), 42, y, french ? 760 : 524);
      g.textAlign = 'right'; g.font = display(110); g.fillText(tr(value), w - 42, y, 766);
    });
  });
  return board(kit, G, map, 1400, 1000, 1350, true);
}

export function recordStations(kit, T, parent, records, cab, heroFrame) {
  // The fixed hero never cuts to a close-up. Keep the canvas coordinates but upload fewer pixels.
  const texture = heroFrame ? (w, h, draw) => textTexture(Math.round(w / 4), Math.round(h / 4), (g, cw, ch) => {
    g.scale(cw / w, ch / h); draw(g, w, h);
  }) : textTexture;
  return [
    ['modbus', operatorDesk, -3960], ['access', accessBoard, -2370],
    ['trace', chartRecorder, -550], ['soak', productionBoard, 1370],
  ].map(([program, make, x]) => {
    const group = sub(parent, x, 4100), record = records[program];
    return { program, group, record, ...make(kit, T, group, record, texture, cab) };
  });
}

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
  kit.print(G, tr('Rejects'), 300, 70, PX, 560, BZ + 242);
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
    kit.print(G, tr(word, 'door lamp'), 150, 50, PX - 170 + i * 170, 1690, 142); return [lamp(G, T.lamp, PX - 170 + i * 170, 1800, 140, { r: 34 }), n];
  });
  const buttons = [['open_pb', 'Open', T.lamp], ['close_pb', 'Close', T.lamp], ['stob_pb', 'Stop', T.band]].map(([n, word, c], i) => {
    kit.print(G, tr(word, 'door button'), 150, 50, PX - 170 + i * 170, 1290, 142); return [button(G, c, PX - 170 + i * 170, 1400, 140, { r: 30 }), n];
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
  kit.print(G, tr('Motor 1'), 130, 44, ...st.at(-90, 115).slice(0, 2), 700 + 70); kit.print(G, tr('Motor 2'), 130, 44, -1250 + 70, 1150 + 115, 770);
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
  kit.print(G, tr('Pump'), 200, 50, -900, 1360, 472);
  return {
    name: 'Tank', program: 'tank', trend: [['Pump', 'pump_out', 'bit'], ['Level, raw value', 'level_hmi', 'num', [0, 200]]],
    anchor: new THREE.Vector3(0, 3200, 0), look: { x: 0, z: 300, d: 8000, y: 1400 },
    update(sig) { return pump(sig('pump_out')); },
    // level_hmi is an INT in the program, recorded as an unsigned word, so 65531 is -5
    values: sig => { const w = sig('level_hmi'), v = w >= 32768 ? w - 65536 : w; return [['Pump', on(sig('pump_out'))], ['Level, raw value', v > 200 || v < 0 ? `${v}, from a test value out of range` : String(v)]]; },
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
  kit.print(G, tr('Pass'), 140, 46, 1090, 1580, 76); kit.print(G, tr('Fail'), 140, 46, 1090, 1420, 76);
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
  kit.print(G, tr('Status'), 160, 46, 100, 520, 792);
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
  kit.print(G, tr('Call'), 120, 44, PX - 170, 1900, 102); kit.print(G, tr('Floor'), 120, 44, PX + 20, 1900, 102);
  kit.print(G, tr('Moving', 'panel'), 140, 40, PX + 190, 1830, 102); kit.print(G, tr('Fault'), 140, 40, PX + 190, 1670, 102); kit.print(G, tr('Disabled'), 140, 40, PX + 190, 1510, 102);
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
