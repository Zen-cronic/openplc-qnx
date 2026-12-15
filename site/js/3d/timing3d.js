import * as THREE from 'three';
import { block } from '../../floor/shopfloor-kit.js';
import { L, fixed } from '../lang.js';
import { SCAN_MS, DETAIL_MS, TERMINATIONS_MS } from './facts.js';

const count = TERMINATIONS_MS.length;
const under = TERMINATIONS_MS.filter(ms => ms < DETAIL_MS).length;
const slowest = Math.max(...TERMINATIONS_MS);

export function connect({ watch }) {
  const flat = document.querySelector('#times'), reading = document.querySelector('#ruler-text');
  const detail = document.querySelector('[data-range="detail"]');
  watch(detail, { attributeFilter: ['aria-pressed'] });
  watch(reading, { childList: true, subtree: true, characterData: true });
  return {
    flat: [flat], label: flat.getAttribute('aria-label'),
    light: { half: 840, reach: 2000, maps: [1536, 1024], normalBias: 0.45 },
    build: look => ruler(look, () => detail.getAttribute('aria-pressed') === 'true', () => {
      const value = parseFloat(reading.querySelector('b')?.textContent);
      return TERMINATIONS_MS.indexOf(value);
    }),
  };
}

// Positions stay indexed by measurement in both layouts. Count in microseconds
// so readings exactly on a tick always fall in the bin starting at that tick.
function columns(limit, step, start, span, height, z) {
  const scan = limit === SCAN_MS;
  const bins = Math.round(limit / step), pitch = span / bins;
  const across = scan ? 3 : 4, layer = across * across;
  const cell = scan ? pitch : pitch / across, edge = 0.9 * cell;
  const groups = Array.from({ length: bins + 1 }, () => []);
  const binOf = ms => Math.min(bins, Math.floor(Math.round(ms * 1000) / (step * 1000)));
  TERMINATIONS_MS.forEach((ms, i) => groups[binOf(ms)].push(i));
  const points = [];
  groups.forEach((group, bin) => {
    // Keep sparse readings at their measured x, including the slowest.
    // Separate the close pair in depth so both top faces remain visible.
    if (scan && group.length <= across) {
      group.forEach((i, n) => {
        const x = start + span * TERMINATIONS_MS[i] / limit;
        points[i] = new THREE.Vector3(x, height + edge / 2, z + (n - 1) * across * cell);
      });
      return;
    }
    // A scan cube occupies 90% of a 0.125 ms bin. Stagger
    // neighbouring three-wide stacks in depth to keep their faces separate.
    const lane = scan ? [0, -1, 1][bin % across] * across * cell : 0;
    const mid = scan ? Math.max(1.5, bin + 0.5) * pitch : (bin + 0.5) * pitch;
    group.forEach((i, n) => {
      points[i] = new THREE.Vector3(
        start + mid + (n % across - (across - 1) / 2) * cell,
        height + Math.floor(n / layer) * cell + edge / 2,
        z + lane + (Math.floor(n / across) % across - (across - 1) / 2) * cell,
      );
    });
  });
  // Aim at a real top face even when the last layer is incomplete.
  function top(group) {
    if (!group.length) return [start + span, height, z];
    const back = Math.floor((group.length - 1) / layer) * layer;
    const p = points[group[Math.min(back + 1, group.length - 1)]];
    return [p.x, p.y + edge / 2, p.z];
  }
  const peak = top(groups.reduce((a, b) => a.length >= b.length ? a : b));
  // Swap within the same bin so a marked reading cannot be buried inside a layer.
  function positions(mark) {
    if (mark < 0) return points;
    const group = groups[binOf(TERMINATIONS_MS[mark])];
    if (scan && group.length <= across) return points;
    const exposed = group.at(-1), placed = points.slice();
    placed[mark] = points[exposed];
    placed[exposed] = points[mark];
    return placed;
  }
  return { positions, edge, peak, end: top(groups[binOf(slowest)]) };
}

function ruler({ model, w, kit, M, T, aim, project, tag, print }, detail, marked) {
  const width = 1160, perPixel = width / w;
  const height = Math.min(156, Math.max(60, 39 * perPixel));
  // Leave nine cube depths behind the longest ticks.
  const depth = 324, front = depth * 0.66, z = -depth * 0.15;
  const span = w < 500 ? 950 : 1000, start = -510;
  const layouts = [
    columns(SCAN_MS, 0.125, start, span, height, z),
    columns(DETAIL_MS, 0.025, start, span, height, z),
  ];
  // Centre the top cube and the near bottom edge, allowing for a row of tags.
  const [, top, back] = layouts[0].peak, angle = THREE.MathUtils.degToRad(22);
  const headroom = w < 310 ? 74 : w < 590 ? 56 : 44;
  const center = (top - (front + back) * Math.tan(angle) + headroom * perPixel / Math.cos(angle)) / 2;
  aim(width, [0, center, 0], 22, 0, 11);
  kit.put(block(1096, height, depth, 4, 2), M.stainless, 0, height / 2, front - depth / 2);
  const ink = new THREE.MeshBasicMaterial({ color: T.ink });
  for (let i = 0; i <= 100; i++) {
    const major = i % 20 === 0;
    const length = depth * (major ? 0.61 : i % 10 === 0 ? 0.43 : i % 5 === 0 ? 0.32 : 0.17);
    const thick = Math.max(major ? 2.8 : 1.1, (major ? 1.7 : 0.75) * perPixel);
    kit.put(new THREE.BoxGeometry(thick, 0.6, length), ink, start + span * i / 100, height, front - 5 - length / 2);
  }
  kit.flush(model);

  const baseline = project(layouts[0].peak).y - (w < 500 ? 10 : 15);
  function caption(point, text, left, right) {
    return tag(point, { text, left: w * left + 2, right: w * right - 2, lead: project(point).y - baseline });
  }
  const scales = layouts.map(({ peak, end }, index) => {
    const numbers = new THREE.Group();
    model.add(numbers);
    const limit = index ? DETAIL_MS : SCAN_MS;
    for (let i = 0; i <= 5; i++) {
      const tick = +(limit * i / 5).toFixed(1);
      const value = (i === 5 ? `${tick} ms` : String(tick)).replace('.', L('.', ','));
      print(numbers, value, i === 5 ? 2 * (540 - start - span) : 134, height * 0.66,
        start + span * i / 5, height * 0.51, front + 0.4);
    }
    const tags = [caption(peak, L(`${under} of ${count} under ${DETAIL_MS} ms`, `${under} sur ${count} en moins de ${String(DETAIL_MS).replace('.', ',')}\u00a0ms`), 0, index ? 0.56 : 0.343)];
    if (index) {
      tags.push(caption(end, L(`${count - under} more, up to ${slowest.toFixed(1)} ms`, `${count - under} autres, jusqu’à ${fixed(slowest, 1)}\u00a0ms`), 0.56, 1));
    } else {
      // Print the remaining interval flush with the steel, behind the ticks.
      const left = start + span * slowest / SCAN_MS, length = start + span - left;
      const inset = depth * 0.32, border = Math.max(1, perPixel);
      function surface(color, dx, dz, y) {
        const face = new THREE.Mesh(new THREE.PlaneGeometry(length - 2 * dx, inset - 2 * dz),
          new THREE.MeshBasicMaterial({ color }));
        face.rotation.x = -Math.PI / 2;
        face.position.set(left + length / 2, height + y, z);
        numbers.add(face);
      }
      surface(T['rule-strong'], 0, 0, 0.1);
      surface(T['sheet-2'], border, border / Math.sin(angle), 0.2);
      tags.push(caption(end, L(`Slowest: ${slowest.toFixed(2)} ms`, `Le plus lent\u00a0: ${fixed(slowest, 2)}\u00a0ms`), 0.343, 0.635),
        caption([left + length * 0.56, height + 0.2, z], L('Time left in the scan', 'Temps restant dans le cycle'), 0.635, 1));
    }
    return { numbers, tags };
  });

  const finish = M.nameplate.clone();
  finish.color.setScalar(1); // The instance attribute supplies the ink for each cube.
  const cube = block(1, 1, 1, 0.075);
  const cubes = new THREE.InstancedMesh(cube, finish, count);
  cubes.castShadow = cubes.receiveShadow = true;
  cubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  model.add(cubes);
  const normal = new THREE.Color(T.ink), selected = new THREE.Color(T.red);
  const matrix = new THREE.Matrix4(), point = new THREE.Vector3();
  let previous, position, goal, since, highlight, scan, fine;
  return (now, jump) => {
    const next = Number(detail()), markedIndex = marked();
    if (highlight !== markedIndex) {
      [scan, fine] = layouts.map(layout => layout.positions(markedIndex));
      for (let i = 0; i < count; i++) cubes.setColorAt(i, i === markedIndex ? selected : normal);
      cubes.instanceColor.needsUpdate = true;
      highlight = markedIndex;
    }
    if (goal !== next) {
      previous = position ?? next;
      goal = next;
      since = now;
      scales.forEach(({ numbers, tags }, i) => {
        numbers.visible = i === goal;
        for (const el of tags) el.hidden = i !== goal;
      });
    }
    const t = jump || previous === goal ? 1 : Math.min(1, (now - since) / 399);
    const k = THREE.MathUtils.lerp(previous, goal, t * t * (3 - 2 * t));
    position = k;
    const edge = THREE.MathUtils.lerp(layouts[0].edge, layouts[1].edge, k);
    for (let i = 0; i < count; i++) {
      point.lerpVectors(scan[i], fine[i], k);
      matrix.makeScale(edge, edge, edge).setPosition(point);
      cubes.setMatrixAt(i, matrix);
    }
    cubes.instanceMatrix.needsUpdate = true;
    cubes.computeBoundingSphere();
    if (t === 1) previous = goal;
    return t < 1;
  };
}
