// Distances for the recorded machines, in metres. Integrate the recorded on
// intervals, so dropping a frame or pausing cannot change which case is at a tool.
import { ramp } from './packing.js';

function intervals(replay, name) {
  const { outputs, scan_ms, scans } = replay.doc, edges = outputs[name];
  const seconds = scan_ms / (1000 * replay.rate);
  return edges.flatMap(([scan, on], i) => on ? [[scan * seconds, (edges[i + 1]?.[0] ?? scans) * seconds]] : []);
}

export function motor(replay, name, speed = 0.4) {
  if (!replay) return () => 0;
  const runs = intervals(replay, name), period = replay.span / (1000 * replay.rate);
  const distance = t => speed * runs.reduce((s, [a, b]) => s + Math.max(0, Math.min(t, b) - a), 0);
  const lap = distance(period);
  return t => Math.floor(t / period) * lap + distance(t % period);
}

export const EXIT_Z = 0.72;
const HOME = -0.55, FACE = 0.03 + 0.16, PUSH = 0.65, RETURN = 0.4;

// One case per actuator pulse. The short roller table queues the next case
// against the stop while the ram is extended, even if the infeed has stopped.
export function packagingMotion(replay) {
  const feed = motor(replay, 'Motor_1', 0.6), exit = motor(replay, 'Motor_2');
  if (!replay) return { feed, exit, at: () => ({ ram: HOME, boxes: [] }) };
  const span = replay.span / (1000 * replay.rate), strokes = intervals(replay, 'Linear_actuator');
  const pitch = feed(span) / strokes.length, origin = feed(intervals(replay, 'Filling_Process')[0][0]);
  function at(time) {
    const t = time % span, boxes = [];
    let ram = HOME;
    // Last discharge can still be on belt 2 when the recording wraps.
    for (let i = -1; i < strokes.length; i++) {
      const [start, end] = strokes.at(i), offset = i < 0 ? span : 0;
      const age = t + offset - start;
      if (age < 0) continue;
      const z = Math.max(0, FACE + HOME + (EXIT_Z - FACE - HOME) * ramp(age, PUSH));
      if (t + offset < end + RETURN) ram = HOME + (EXIT_Z - FACE - HOME) *
        (ramp(age, PUSH) - ramp(t + offset - end, RETURN));
      const x = Math.max(0, exit(t + offset) - exit(start + PUSH));
      boxes.push({ x, z });
    }
    const released = strokes.reduce((s, [, end]) => s + ramp(t - end - RETURN, 0.6), 0);
    for (let i = 0; i <= strokes.length + 2; i++) {
      if (i < strokes.length && t >= strokes[i][0]) continue;
      const x = Math.min(feed(t) - origin - i * pitch, (released - i) * 0.45);
      boxes.push({ x, z: 0 });
    }
    return { ram, boxes };
  }
  return { feed, exit, at };
}

// A straight train across all three belts. The recorded motors run together.
// Two cases meet the diagonal paddle during the recorded reject interval.
const DX = 0.5, DZ = 0.94, SWING = 0.2;
export const PIVOT = [0.7, 0.36], BLADE = Math.hypot(DX, DZ);
export function sortingMotion(replay) {
  const travel = motor(replay, 'CONV_MOTOR_1');
  if (!replay) return { travel, at: () => ({ angle: 0, boxes: [] }) };
  const span = replay.span / (1000 * replay.rate), [[start, end]] = intervals(replay, 'REJECT_SOL');
  const perLap = 5, pitch = travel(span) / perLap, slope = DZ / DX;
  // Leading corner touches the near face of the 50 mm blade.
  const touch = PIVOT[0] - 0.18 + (PIVOT[1] - 0.16 - 0.025 * BLADE / DX) / slope;
  // Only assign a reject route to cases that arrive while the blade is out.
  const first = travel(start + SWING), rejects = Math.ceil((travel(end) - first) / pitch);
  function at(time) {
    const t = time % span, s = travel(t) - first, boxes = [];
    const angle = Math.atan(slope) * (ramp(t - start, SWING) - ramp(t - end, SWING));
    for (let i = -perLap; i <= 2 * perLap; i++) {
      const x = touch + s - i * pitch;
      const diverted = (i + perLap) % perLap < rejects;
      const z = diverted ? -Math.max(0, x - touch) * slope : 0;
      boxes.push({ x, z });
    }
    return { boxes, angle };
  }
  return { travel, at };
}
