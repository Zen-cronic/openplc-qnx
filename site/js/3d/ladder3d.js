import * as THREE from 'three';
import { block, rod, QUARTER } from '../../floor/shopfloor-kit.js';

const on = el => el.hasAttribute('data-on');
const blocked = row => row.hasAttribute('data-blocked');

export function connect({ watch, dirty, rebuild }) {
  const ladder = document.querySelector('#ladder');
  const rows = () => [...ladder.querySelectorAll('li.rung')];
  const fills = new WeakMap();
  function changed(record) {
    if (record.attributeName !== 'style') return true;
    // Ignore --flow on the list and repeated writes of the same fill.
    const el = record.target;
    if (!el.matches('.sym-block u')) return false;
    const value = el.style.getPropertyValue('--k');
    if (fills.get(el) === value) return false;
    fills.set(el, value);
    return true;
  }
  // The replay can defer a program change until a box clears the gate. Rebuild
  // when it replaces the rows, including when main.js creates them after load.
  watch(ladder, {
    childList: true, subtree: true, characterData: true,
    attributeFilter: ['data-on', 'data-blocked', 'style'],
  }, changes => {
    if (changes.some(c => c.type === 'childList' && (c.target === ladder || c.target.matches('.rung-line, .sym')))) {
      rebuild();
    } else if (changes.some(changed)) dirty();
  });
  watch(document.documentElement, { attributeFilter: ['data-phase'] });
  return {
    flat: [ladder], ready: () => ladder.childElementCount > 0,
    light: { half: 880, reach: 2000, maps: [1536, 1024], normalBias: 0.7 },
    build: look => panel(look, rows()),
  };
}

// A pair of curved, pressed zinc brackets around the square lens.
function bracket() {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 25, -0.87, 0.87, false);
  shape.absarc(0, 0, 20, 0.87, -0.87, true);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: 13, bevelThickness: 0.7, bevelSize: 0.7, bevelSegments: 2, curveSegments: 12,
  });
}

function panel({ model, floor, layer, w, h, T, M, kit, aim, project, onView, print, tag, signal }, rows) {
  const { put, mesh, boltZ } = kit;
  const tilt = THREE.MathUtils.degToRad(19);
  const ladder = new THREE.Group(), height = h * 0.975;
  ladder.rotation.x = -tilt;
  ladder.position.y = height / 2 * Math.cos(tilt) + 6;
  model.add(ladder);
  // Catch the parts' shadows directly on the sheet.
  ladder.add(floor);
  floor.rotation.x = 0;
  floor.material.opacity = 0.16;
  const world = (x, y, z) => ladder.localToWorld(new THREE.Vector3(x, y, z)).toArray();
  aim(w, ladder.position.toArray(), 25);
  const power = signal(T.power), stop = signal(T.red), wait = signal(T.yellow);
  const updates = [];
  const size = Math.min(1.18, Math.max(0.72, w / 560));
  const rail = w * 0.46, railWidth = 16 * size;
  for (const sign of [-1, 1]) {
    const x = sign * rail;
    put(block(railWidth, height - 16, 7, 2), M.bracket, x, 0, 3.5);
    put(block(railWidth * 0.53, height - 48, 2, 0.6), M.slot, x, 0, 7);
    const strip = mesh(block(railWidth * 0.3, height - 50, 1, 0.4), M.base, ladder);
    strip.position.set(x, 0, 8.3);
    for (const end of [-1, 1]) boltZ(x, end * (height / 2 - 16), 7, 1, 3 * size);
    updates.push(phase => { strip.material = phase === 'safe' ? M.base : power; });
  }

  function wire(el, from, to, y) {
    const line = mesh(rod(2.35 * size, to - from, 12), M.cable, ladder);
    line.rotation.z = QUARTER;
    line.position.set((to + from) / 2, y, 6);
    for (const x of [from, to]) put(rod(3.4 * size, 6 * size, 12), M.bracket, x, y, 6, 0, 0, QUARTER);
    updates.push(() => { line.material = on(el) ? power : M.cable; });
  }

  function contact(el, x, y, mark, s) {
    const bars = [-1, 1].map(side => {
      const bar = mesh(block(7 * s, 38 * s, 12, 1), M.sensor, ladder);
      bar.position.set(x + side * 14 * s, y, 6);
      return bar;
    });
    const bridge = mesh(block(25 * s, 5 * s, 8, 1), power, ladder);
    bridge.position.set(x, y - (mark ? 10 * s : 0), 7);
    if (mark) print(ladder, mark, 15 * s, 19 * s, x, y + 4 * s, 12);
    updates.push(() => {
      bridge.visible = on(el);
      for (const bar of bars) bar.material = on(el) ? power : M.sensor;
    });
  }

  function coil(el, row, x, y, mark, s) {
    for (const turn of [0, Math.PI]) {
      put(bracket().scale(s * 1.07, s * 1.06, 0.2), M.slot, x, y, 0, 0, 0, turn);
      put(bracket().scale(s, s, 1), M.bracket, x, y, 1, 0, 0, turn);
    }
    const edge = 23 * s;
    const cube = mesh(block(edge, edge, edge, 2, 2), M.base, ladder);
    cube.position.set(x, y, edge / 2 + 0.5);
    if (mark) print(ladder, mark, edge * 0.72, edge * 0.72, x, y, edge + 0.8, { ink: T.sheet, textFace: true });
    updates.push(phase => {
      cube.material = phase === 'safe' ? stop : blocked(row) ? wait : on(el) ? power : M.base;
    });
  }

  function module(el, x, y, width, s) {
    const bar = el.querySelector('u'), span = width - 23 * s;
    put(block(width, 37 * s, 15, 3), M.enclosure, x, y, 7.5);
    put(block(width - 5, 30 * s, 3, 1), M.base, x, y, 15.5);
    const reading = print(ladder, '', width - 12 * s, 18 * s, x, y + 4 * s, 17.4, { ink: T.sheet });
    put(block(span, 4 * s, 1, 0.4), M.slot, x + 4 * s, y - 10 * s, 17.3);
    const fill = mesh(new THREE.BoxGeometry(span, 4 * s, 1).translate(span / 2, 0, 0), power, ladder);
    fill.position.set(x + 4 * s - span / 2, y - 10 * s, 18);
    const lens = mesh(rod(3 * s, 2, 16), M.lensOff, ladder);
    lens.position.set(x - span / 2 - 4 * s, y - 10 * s, 17);
    lens.rotation.x = QUARTER;
    updates.push(() => {
      lens.material = on(el) ? power : M.lensOff;
      fill.scale.x = Number(bar.style.getPropertyValue('--k')) || 0;
      fill.visible = fill.scale.x > 0;
    });
    return reading;
  }

  const field = rail - railWidth / 2 - 2;
  const layout = rows.map(row => {
    const parts = [...row.querySelectorAll('.sym')];
    const middleValue = parts.length === 3 && parts[1].matches('.sym-block');
    // Give a centre reading its own line when three tags cannot fit side by side.
    const extra = middleValue && w < 320 ? 40 : 0;
    // A full distance reading including the plate needs 142 px. For three
    // parts, reserve space at the sides and give the rest to the centre.
    const wide = Math.max(142, field * 1.16);
    const spaces = [field, field];
    if (parts.length === 2) {
      const value = parts.findIndex(el => el.matches('.sym-block'));
      if (value >= 0) {
        spaces[value] = wide;
        spaces[1 - value] = 2 * field - wide;
      }
    } else {
      // Keep room for the longer status shown while the program is stopped.
      for (const i of [0, 2]) {
        const name = parts[i].querySelector('b');
        const short = name && name.textContent.length <= 5;
        if (middleValue && !extra) spaces[i] = field * (short ? 0.34 : 0.66);
        else spaces[i] = field * (short ? 0.44 : name ? 0.68 : 0.88);
      }
      spaces[1] = 2 * field - spaces[0] - spaces[2];
    }
    return { row, parts, extra, spaces };
  });
  const pitch = (height - layout.reduce((sum, r) => sum + r.extra, 0)) / rows.length;
  let next = height / 2;
  layout.forEach(({ row, parts, extra, spaces }) => {
    const top = next;
    next -= pitch + extra;
    const tagSpace = w < 300 ? 64 : 52;
    const y = top - pitch + 20 * size + tagSpace;
    const source = row.querySelector('.rung-why'), why = document.createElement('p');
    const inset = rail - railWidth / 2 - 8;
    const start = world(-inset, top, 0), finish = world(inset, top, 0);
    const partsTop = world(0, y + 20 * size, 0);
    onView(() => {
      const a = project(start), b = project(finish);
      const line = Math.round((a.y + b.y) / 2);
      why.style.left = Math.min(a.x, b.x) + 'px';
      why.style.top = line + 'px';
      why.style.height = (project(partsTop).y - line - 8) + 'px';
      why.style.width = Math.abs(b.x - a.x) + 'px';
    });
    layer.append(why);
    updates.push(() => {
      if (why.textContent !== source.textContent) why.textContent = source.textContent;
      why.toggleAttribute('data-blocked', blocked(row));
    });

    const wires = row.querySelectorAll('.seg-w');
    let left = -field, end = -rail + railWidth / 2;
    parts.forEach((el, i) => {
      const space = spaces[i], x = left + space / 2;
      const kind = el.matches('.sym-block') ? 'block' : el.matches('.sym-coil') ? 'coil' : 'contact';
      const s = Math.min(size, space / 72);
      const width = kind === 'block' ? Math.min(156 * s, space * 0.84) : (kind === 'coil' ? 50 : 35) * s;
      wire(wires[i], end, x - width / 2, y);
      end = x + width / 2;
      const mark = el.querySelector('i')?.textContent;
      if (kind === 'contact') contact(el, x, y, mark, s);
      if (kind === 'coil') coil(el, row, x, y, mark, s);
      const reading = kind === 'block' ? module(el, x, y, width, s) : null;
      const name = el.querySelector('b, span');
      const drop = i === 1 ? extra : 0;
      const from = world(drop ? -field : left, y, 12), to = world(drop ? field : left + space, y, 12);
      const plate = tag(world(x, y - 19 * s, 12), {
        below: true, lead: 7 + drop,
        bounds() {
          const a = project(from).x, b = project(to).x;
          return [Math.min(a, b) + 1.5, Math.max(a, b) - 1.5];
        },
      });
      plate.toggleAttribute('data-value', Boolean(reading));
      updates.push(() => {
        if (plate.textContent === name.textContent) return;
        plate.textContent = name.textContent;
      });
      left += space;
    });
    wire(wires[parts.length], end, rail - railWidth / 2, y);
  });
  kit.flush(ladder);
  return () => {
    const phase = document.documentElement.dataset.phase;
    for (const update of updates) update(phase);
  };
}
