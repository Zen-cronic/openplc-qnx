// Conveyor 1 and the ten recorded programs, played on the page's own clock. Nothing here is live.
//
// Conveyor 1: the compacted recording (scripts/compact-replay.mjs). Its view at time t is the newest frame at or
// before t, with positions moved part of the way toward the next frame, as the floor view does. It never shows a
// moment the controller did not report.
// Recorded programs: [scan, value] change lists, played in a loop at the recorded scan time.

export function conveyorReplay(doc, { from = 0 } = {}) {
  const frames = doc.frames, last = frames.at(-1)[0], LOOP_GAP = 2000;
  const span = last + LOOP_GAP;
  // Boxes the gate has diverted so far in this replay, at each frame (a box counts once it is in the chute)
  const seen = new Set(), diverted = frames.map(fr => { for (const b of fr[5]) if (b[2] === 1) seen.add(b[0]); return seen.size; });
  let i = 0;
  function at(t) {
    t = ((t % span) + span) % span;
    if (t > last) t = last;
    if (frames[i][0] > t) i = 0;
    while (i + 1 < frames.length && frames[i + 1][0] <= t) i++;
    const a = frames[i], b = frames[i + 1] || a;
    const f = b === a ? 0 : Math.min(1, Math.max(0, (t - a[0]) / Math.min(60, b[0] - a[0] || 1)));
    return { t, frame: a, next: b, f, words: doc.words[a[4]], diverted: diverted[i] };
  }
  return { at, span, config: doc.config, terminateAt: frames.find(fr => doc.words[fr[4]].level === 'alarm')?.[0] ?? 0 };
}

const valueAt = (list, scan) => {
  if (!list || !list.length || scan < list[0][0]) return 0;
  let lo = 0, hi = list.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (list[mid][0] <= scan) lo = mid; else hi = mid - 1; }
  return list[lo][1];
};

export function programReplay(doc, { rate = 1 } = {}) {
  const series = { ...doc.inputs, ...doc.outputs }, span = doc.scans * doc.scan_ms;
  return {
    doc, rate, span,
    scanAt: t => Math.min(doc.scans - 1, Math.floor((((t * rate) % span) + span) % span / doc.scan_ms)),
    get: (name, scan) => valueAt(series[name], scan),
  };
}
