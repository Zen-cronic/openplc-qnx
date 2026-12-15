import * as THREE from 'three';
import { block, rod, turned, lathe, cable, QUARTER } from '../../floor/shopfloor-kit.js';
import { PLATFORM, SCAN_MS } from './facts.js';
import { FR, L } from '../lang.js';

const MANAGER = 'Resource manager';
const watching = L('Watches the runtime.', 'Surveille le runtime.');
const captions = {
  running: [watching, L(`Runs the program every ${SCAN_MS} ms.`, `Exécute le programme toutes les ${SCAN_MS}\u00a0ms.`), L('Owns the motor and gate.', 'Commande le moteur et le volet.')],
  safe: [L('Restarting the runtime.', 'Redémarre le runtime.'), L('Terminated.', 'Arrêté de force.'), L('Turned the motor off.', 'A coupé le moteur.'), L('Motor off. Gate closed.', 'Moteur arrêté. Volet fermé.')],
  waiting: [watching, L('Running again.', 'De nouveau en marche.'), L('Keeps the motor off until Start.', 'Garde le moteur arrêté jusqu’à Marche.'), L('Stopped. Waiting for Start.', 'Arrêté. En attente de Marche.')],
};

export function connect({ mount, watch }) {
  const flow = mount.parentElement;
  const motor = flow.querySelector('[data-say="motor"]'), gate = flow.querySelector('[data-say="gate"]');
  watch(document.documentElement, { attributeFilter: ['data-phase'] });
  for (const word of [motor, gate]) watch(word, { childList: true, characterData: true, subtree: true });
  const outputs = () => `${L('Motor', 'Moteur')} ${motor.textContent.toLowerCase()}. ${L('Gate', 'Volet')} ${gate.textContent.toLowerCase()}.`;
  return {
    flat: [...flow.children].filter(el => el !== mount),
    light: { half: 850, reach: 2000, maps: [1536, 1024], normalBias: 0.85 },
    build: look => processes(look, outputs, motor),
  };
}

// Interpolate between two bends of the same lead so both ends stay attached.
function connector({ kit, M, model }, start, end, y, z) {
  const { put, group, mesh } = kit;
  const socket = end - 18, travel = 114;
  const rim = socket - 1, pinLength = 12, nose = 4 + pinLength / 2;
  put(turned(25, 12, 2), M.bracket, end - 6, y, z, 0, 0, QUARTER);
  put(rod(20, 7), M.sensor, end - 14.5, y, z, 0, 0, QUARTER);
  put(rod(12, 2), M.slot, rim + 1, y, z, 0, 0, QUARTER);
  put(turned(15, 12, 2), M.bracket, start + 6, y, z, 0, 0, QUARTER);
  const plug = group(model, socket, y, z, () => {
    put(turned(18, 28, 3), M.guard, -19, 0, 0, 0, 0, QUARTER);
    put(turned(16, 9, 1), M.bracket, -6, 0, 0, 0, 0, QUARTER);
    put(rod(10, pinLength), M.fastener, nose - pinLength / 2, 0, 0, 0, 0, QUARTER);
    for (const x of [-35, -30, -24]) put(rod(18.5, 2), M.slot, x, 0, 0, 0, 0, QUARTER);
  });
  const bend = k => {
    const tip = socket - travel * k - 32, span = tip - start;
    return cable([[start, y, z], [start + span * 0.24, y - 4, z],
      [start + span * 0.5, y - 18 - 34 * k, z + 12 + 16 * k],
      [tip - span * 0.2, y - 4, z], [tip, y, z]], 7);
  };
  const lead = bend(0), loose = bend(1);
  for (const key of ['position', 'normal']) lead.morphAttributes[key] = [loose.attributes[key]];
  const cord = mesh(lead, M.cable, model);
  return {
    gap: [(socket - travel + nose + rim) / 2, y, z],
    move(k) {
      plug.position.x = socket - travel * k;
      cord.morphTargetInfluences[0] = k;
    },
  };
}

function processes(look, outputs, motor) {
  const { model, w, h, T, kit, M, std, signal, aim, tag, project, print } = look;
  const { put, mesh, boltZ, boltY } = kit;
  const tall = matchMedia('(max-width: 720px)').matches;
  const half = tall ? 354 : 710, depth = tall ? 375 : 250;
  const base = 72;
  const sup = tall ? [-217, 308, -214] : [-555, 120, -115];
  const run = tall ? [-217, base, 188] : [-288, base, 66];
  const dev = tall ? [217, base, 188] : [185, base, 66];
  const belt = tall ? [63, 308, -214] : [380, base, -10];
  const bw = tall ? 220 : 232;
  // Centre the projected edges of the plate, including the nearer front corner.
  if (tall) aim(870, [24, 210, 0], 28, -4);
  else aim(1750, [12, 136, 0], 26, -8);
  put(block(2 * half, base, 2 * depth, 10, 2), M.base, 0, base / 2, 0);
  put(block(2 * half - 20, 5, 2 * depth - 20, 2), M.slot, 0, base - 4, 0);
  for (const x of [-half + 26, half - 26]) {
    for (const z of [depth - 26, 26 - depth]) boltY(x, base, z, 7);
  }
  if (tall) {
    put(block(half * 2 - 24, sup[1] - base, 332, 8), M.base, 0, (base + sup[1]) / 2, -197);
  } else {
    put(block(260, sup[1] - base, 212, 6), M.base, sup[0], (sup[1] + base) / 2, sup[2]);
  }
  const plateX = tall ? 0 : -414;
  put(block(216, 52, 5, 2), M.nameplate, plateX, base / 2, depth + 2);
  print(model, PLATFORM, 168, 38, plateX, base / 2, depth + 5);
  for (const dx of [-94, 94]) boltZ(plateX + dx, base / 2, depth + 5, 1, 4);

  // The top terminals, ribbed cover and a lens on its own bezel are common
  // to all three housings. The front plate faces the viewer.
  function unit([x, y, z], name, housing = M.enclosure) {
    const face = z + 90;
    put(block(bw - 14, 16, 164, 3), M.guard, x, y + 8, z);
    put(block(bw, 184, 180, 8, 2), housing, x, y + 107, z);
    put(block(bw - 8, 5, 176, 1), M.slot, x, y + 198, z);
    put(block(bw - 4, 12, 178, 4), housing, x, y + 205, z);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) put(block(6, 3, 102, 1), M.slot, x + side * (55 + i * 10), y + 211, z);
      for (const dy of [33, 182]) boltZ(x + side * (bw / 2 - 18), y + dy, face, 1, 4.5);
    }
    put(block(bw - 18, 20, 6, 2), M.base, x, y + 48, face);
    for (let i = -4; i <= 4; i++) put(rod(5.3, 3, 12), M.fastener, x + i * 20, y + 48, face + 4, QUARTER);
    const lines = name === MANAGER ? (FR ? ['Gestionnaire', 'de ressources'] : name.split(' ')) : [name];
    const lettering = lines.map((text, i) => print(model, text, bw - 24, lines.length > 1 ? 49 : 64,
      x, y + 116 + ((lines.length - 1) / 2 - i) * 52, face + 0.5));
    put(turned(38, 13, 3), M.sensor, x, y + 217, z);
    put(turned(33, 6, 2), M.bracket, x, y + 226, z);
    const lens = mesh(lathe([[29, 0], [29, 12], [26, 20], [20, 25], [0, 28]]), M.base, model);
    lens.position.set(x, y + 229, z);
    return { lens, lettering, anchor: [x, y + 257, z] };
  }
  // Isolate the runtime's cover and body from the kit's shared enclosure finish.
  const housing = M.enclosure.clone();
  const dim = housing.color.clone().lerp(new THREE.Color(T['rule-strong']), 0.9);
  const supervisor = unit(sup, L('Supervisor', 'Superviseur')), runtime = unit(run, L('PLC runtime', 'Runtime'), housing);
  const manager = unit(dev, MANAGER);
  const idle = std(T['sheet-2'], 0.55, 0, 0.2), dark = std(T['rule-strong'], 0.65, 0, 0.15);
  const power = signal(T.power), red = signal(T.red), yellow = signal(T.yellow);
  const watchLead = tall
    ? [[-107, 406, -181], [-71, 390, -136], [-67, 290, -23], [-67, 194, 142], [-107, 182, 159]]
    : [[-439, 222, -73], [-393, 216, -71], [-360, 184, -54], [-352, 180, -24]];
  put(cable(watchLead, 5), M.powerCable);
  const plug = connector(look, run[0] + bw / 2, dev[0] - bw / 2, base + 100, run[2] + 32);

  const line = new THREE.Group(), scale = tall ? 0.18 : 0.21;
  line.position.set(...belt);
  line.scale.setScalar(scale);
  model.add(line);
  kit.flush(model);
  const conveyor = kit.conveyor(line, 1400, { top: 650, w: 510, motorSide: 1, lampColor: T.power });
  for (const x of [350, 902]) {
    put(block(355, 314, 335, 8), M.carton, x, conveyor.top + 157, 0);
    put(block(356, 3, 40, 1), M.pallet, x, conveyor.top + 315, 0);
  }
  kit.flush(line);
  const drive = line.localToWorld(new THREE.Vector3(960, 10, 455)).toArray();
  const powerLead = tall
    ? [[327, 150, 188], [340, 144, 123], [334, 114, 8], [329, 300, -29], [316, 319, -85], drive]
    : [[301, 150, 112], [331, 142, 115], [366, 87, 148], [447, 80, 154], [513, 80, 132], drive];
  put(cable(powerLead, 8), M.powerCable);
  kit.flush(model);

  const boxes = line.localToWorld(new THREE.Vector3(902, conveyor.top + 317, 0)).toArray();
  const anchors = [supervisor.anchor, runtime.anchor, manager.anchor, boxes];
  function caption(point, left, right, baseline, below = false) {
    return tag(point, { left: left * w + 4, right: right * w - 4, below, lead: Math.abs(project(point).y - baseline) });
  }
  let labels;
  if (tall) {
    const top = project(supervisor.anchor).y - 12, bottom = h / 2 + w * 0.49;
    labels = [
      caption(anchors[0], 0, 0.5, top),
      caption([run[0], base, run[2] + 85], 0, 0.5, bottom, true),
      caption([dev[0], base, dev[2] + 85], 0.5, 1, bottom, true),
      caption(boxes, 0.5, 1, top),
    ];
  } else {
    const top = project(supervisor.anchor).y - w * 0.013, bounds = [0.01, 0.245, 0.487, 0.735, 0.99];
    labels = anchors.map((point, i) => caption(point, bounds[i], bounds[i + 1], top));
  }
  const gap = tall
    ? caption(plug.gap, 0.03, 0.97, h / 2 - w * 0.05)
    : caption(plug.gap, 0.32, 0.69, h / 2 + w * 0.09, true);
  gap.textContent = L('Connection closed by QNX.', 'Connexion fermée par QNX.');

  let position = 0, from = 0, goal = 0, since = 0;
  return (now, jump) => {
    const phase = document.documentElement.dataset.phase, safe = phase === 'safe';
    const words = captions[phase];
    labels.forEach((el, i) => {
      const text = words[i] ?? outputs();
      if (el.textContent !== text) el.textContent = text;
    });
    supervisor.lens.material = safe ? yellow : idle;
    runtime.lens.material = safe ? dark : power;
    housing.color.copy(safe ? dim : M.enclosure.color);
    for (const { face } of runtime.lettering) face.material.opacity = safe ? 0.62 : 1;
    manager.lens.material = safe ? red : phase === 'waiting' ? yellow : power;
    conveyor.run(phase === 'running' && motor.textContent === L('On', 'En marche'), 0);
    if (goal !== Number(safe)) {
      from = position;
      goal = Number(safe);
      since = now;
    }
    const t = jump || position === goal ? 1 : Math.min(1, (now - since) / 180);
    position = goal + (from - goal) * (1 - t) ** 3;
    plug.move(position);
    gap.hidden = !safe || t < 1;
    return t < 1;
  };
}
