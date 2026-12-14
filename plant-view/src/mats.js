// Finishes, one set per machine, so a selection can dim every other machine. Colours are the B2 night-floor tokens.
import * as THREE from 'three';

export const C = {
  page: '#1E1C1B', floor: '#2A2725', walk: '#33302E', wall: '#33302E', band: '#121110', rule: '#4A4643', steel: '#8F877F',
  steelLight: '#9A938B', body: '#C4BDB4', light: '#ECE7E0', dark: '#121110', belt: '#2B2725', beltLine: '#6A615B',
  box: '#ECE7E0', tape: '#C4BDB4', yellow: '#FFD84A', red: '#C8202A', redLine: '#FF8A85', blue: '#5AA9F5', wire: '#3F86D9',
  green: '#3DBE7E', lampOff: '#5A524D', ink: '#F2EEE8',
};

const sets = new Map();
// Linear factor. 0.12 reads as about 38% brightness on screen, after the sRGB conversion.
const DIM = 0.12;
// kind: 'std' lit surfaces, 'lamp' self-lit indicators (MeshBasic, dimmed with the rest)
function make(color, kind = 'std', extra = {}) {
  const m = kind === 'lamp' ? new THREE.MeshBasicMaterial({ color, toneMapped: false, ...extra }) : new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.08, ...extra });
  m.userData.base = new THREE.Color(color);
  return m;
}
const KINDS = {
  // Low metalness: with no environment map, metal reads dark on the night floor, so frames would sink into it
  steel: [C.steel, 'std', { metalness: 0.12, roughness: 0.55 }], steelLight: [C.steelLight, 'std', { metalness: 0.1, roughness: 0.55 }],
  body: [C.body], light: [C.light], dark: [C.dark, 'std', { roughness: 0.6 }], belt: [C.belt, 'std', { roughness: 0.9 }],
  beltLine: [C.beltLine], box: [C.box, 'std', { roughness: 0.85 }], tape: [C.tape], yellow: [C.yellow, 'std', { roughness: 0.55 }],
  red: [C.red], blue: [C.blue], wire: [C.wire, 'std', { roughness: 0.6 }], rule: [C.rule], screen: ['#121110', 'std', { roughness: 0.3, metalness: 0.1 }],
  lampGreen: [C.green, 'lamp'], lampRed: [C.red, 'lamp'], lampYellow: [C.yellow, 'lamp'], lampBlue: [C.blue, 'lamp'], lampOff: [C.lampOff, 'std', { roughness: 0.4 }],
  glow: [C.ink, 'lamp'],
};
export function mats(id) {
  if (!sets.has(id)) {
    const set = {};
    for (const [k, [c, kind, extra]] of Object.entries(KINDS)) set[k] = make(c, kind, extra);
    set.custom = (key, color, kind, extra) => (set[key] ??= make(color, kind, extra));
    sets.set(id, { set, dim: 1, target: 1 });
  }
  return sets.get(id).set;
}
// A lamp that switches colour keeps its base colour in step, so dimming still applies
export function setBase(m, color) { m.userData.base.set(color); m.userData.dirty = true; }

// Machines in `keep` stay at full strength, all others fade toward the night. Returns true while still moving.
export function applyDim(keep, dt) {
  let moving = false;
  for (const [id, s] of sets) {
    s.target = !keep || keep.has(id) ? 1 : DIM;
    const before = s.dim;
    s.dim += (s.target - s.dim) * (dt == null ? 1 : 1 - Math.exp(-7 * dt));
    if (Math.abs(s.target - s.dim) < 0.004) s.dim = s.target;
    const changed = s.dim !== before;
    if (changed) moving = true;
    for (const m of Object.values(s.set)) {
      if (!m?.isMaterial) continue;
      if (changed || m.userData.dirty) { m.color.copy(m.userData.base).multiplyScalar(s.dim); m.userData.dirty = false; }
    }
  }
  return moving;
}
export const dimOf = id => sets.get(id)?.dim ?? 1;
