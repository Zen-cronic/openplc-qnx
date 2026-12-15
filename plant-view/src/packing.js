// Metres and seconds. One index advances the entire train by one case pitch.
// Positions are absolute functions of plant time, including the handoff to the robot.
import { byId } from './layout.js';

export const CASE = [0.42, 0.30, 0.38], BELT = 0.802, HEAD = 0.5, PRESS_Z = 3.3;
export const START = 5, PITCH = 1.35, TURN = 5, PICK = TURN + 3;
export const FEED_Z = PRESS_Z + 1.5 * PITCH;
export const CORNER = PRESS_Z - TURN * PITCH, END = (PICK - TURN) * PITCH;
export const SEAL_Z = -1.6, TOP = BELT + CASE[1], TAPE = 0.012;
const SETTLE = 0.15, STROKE = 0.55, HOLD = 0.4, ADVANCE = 1.8;
const DWELL = 2 * (SETTLE + STROKE) + HOLD;
export const CYCLE = DWELL + ADVANCE;
export function ramp(t, duration) {
  const k = Math.max(0, Math.min(1, t / duration));
  return k * k * (3 - 2 * k);
}

export function packingAt(t) {
  const cycle = Math.floor(t / CYCLE), elapsed = t - cycle * CYCLE;
  const advance = ramp(elapsed - DWELL, ADVANCE);
  const down = ramp(Math.min(elapsed, DWELL - elapsed) - SETTLE, STROKE);
  const bottom = TOP + (2 - HEAD / 2 - TOP) * (1 - down);
  return { cycle, elapsed, advance, travel: (cycle + advance) * PITCH, headY: bottom + HEAD / 2 };
}

// Slot 0 is at the press during the dwell. At the elbow a case transfers sideways without spinning.
export function caseAt(slot, advance) {
  const s = (slot + advance) * PITCH;
  return { x: Math.max(0, s - TURN * PITCH), z: Math.max(CORNER, PRESS_Z - s) };
}

// The near end is the infeed. Raise the next case out of the magazine,
// then slide it onto the roller. The case below becomes the new top at wrap.
export function onBelt({ elapsed, advance }, draw) {
  const lift = ramp(advance, 0.5);
  const y = BELT - CASE[1] * (1 - lift);
  draw(0, FEED_Z, y - CASE[1]);
  draw(0, Math.min(FEED_Z, caseAt(-2, advance).z), y);
  const last = elapsed < GRIP ? PICK : PICK - 1;
  for (let slot = -1; slot <= last; slot++) {
    const { x, z } = caseAt(slot, advance);
    draw(x, z, BELT);
  }
}

const line = byId.get('packing'), robot = byId.get('palletizer');
const pickup = { x: line.x + END - robot.x, z: line.z + CORNER - robot.z, y: BELT };
export const GRIP = SETTLE + STROKE / 2, WRIST = 0.545;
export const LAYER = 6, LOAD = 2 * LAYER;
export function palletSlot(i) {
  return { x: 1.1 + (i % 3 - 1) * 0.44, z: 0.7 + Math.floor(i % LAYER / 3) * 0.4,
    y: 0.15 + Math.floor(i / LAYER) * (CASE[1] + TAPE) };
}

// Follow the same case from the end roller to its individual pallet position.
// The loaded pallet lowers into the floor lift before the next empty deck rises.
export function robotAt({ cycle, elapsed }) {
  const n = cycle % LOAD, target = palletSlot(n), release = DWELL + ADVANCE / 4;
  const swing = ramp(elapsed - 2 * GRIP, DWELL - 2 * GRIP) - ramp(elapsed - release - GRIP, CYCLE - release - GRIP);
  const lift = 1 - ramp(GRIP - Math.abs(elapsed - GRIP), GRIP) - ramp(GRIP - Math.abs(elapsed - release), GRIP);
  const angle = p => Math.atan2(-p.z, p.x), radius = p => Math.hypot(p.x, p.z);
  const yaw = angle(pickup) + (angle(target) - angle(pickup)) * swing;
  const reach = radius(pickup) + (radius(target) - radius(pickup)) * swing;
  const base = pickup.y + (target.y - pickup.y) * swing;
  const y = base + (1.1 - base) * lift;
  const held = elapsed >= GRIP && elapsed < release;
  const placed = n + Number(elapsed >= release);
  const lower = placed === LOAD ? ramp(elapsed - release - GRIP, CYCLE - release - GRIP) : 0;
  const raise = n === 0 ? 1 - ramp(elapsed, DWELL) : 0;
  return { yaw, reach, y, held, placed, deckY: -(lower + raise) * (0.15 + 2 * (CASE[1] + TAPE)) };
}

// Two-link inverse kinematics in the arm's vertical plane, elbow above the load.
export const UPPER = 1.2, FORE = 1.05;
export function joints({ reach, y }) {
  const x = reach - 0.1, dy = y + CASE[1] + TAPE + WRIST - 1;
  const elbow = -Math.acos((x * x + dy * dy - UPPER ** 2 - FORE ** 2) / (2 * UPPER * FORE));
  const shoulder = Math.atan2(dy, x) - Math.atan2(FORE * Math.sin(elbow), UPPER + FORE * Math.cos(elbow));
  return { shoulder, elbow };
}
