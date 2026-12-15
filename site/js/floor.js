// The ten other machines on the first screen. Each rung's outputs replay one third-party program's outputs, recorded
// scan by scan on the QNX virtual machine (floor/recordings/third-party/), in a loop at the recorded scan time.
// Nothing here is live: a recording is a list of [scan, value] steps for each output. The rungs move on to the
// recording's next moment only every 3 s, so the coils change calmly rather than blink.
const BASE = new URL('../floor/recordings/third-party/', import.meta.url);
// While the page stands still, each machine shows the moment this far through its recording
const STILL_AT = 0.43;
const STEP_MS = 3000;

const valueAt = (steps, scan) => { let v = 0; for (const [s, x] of steps) { if (s <= scan) v = x; else break; } return v; };

export async function createFloor(list) {
  const rungs = [...list.querySelectorAll('[data-prog]')];
  const loaded = await Promise.all(rungs.map(li => fetch(new URL(`${li.dataset.prog}.json`, BASE)).then(r => r.ok ? r.json() : null).catch(() => null)));
  const machines = rungs.map((li, i) => ({
    rec: loaded[i],
    coils: [...li.querySelectorAll('[data-out]')].map(n => ({ n, key: n.dataset.out, on: null })),
    nums: [...li.querySelectorAll('[data-num]')].map(n => ({ n: n.querySelector('b'), key: n.dataset.num, v: null })),
  })).filter(m => m.rec);
  let t0 = performance.now(), held = 0, shownAt = -Infinity;
  function show(m, scan) {
    for (const c of m.coils) { const on = !!valueAt(m.rec.outputs[c.key] || [], scan); if (on !== c.on) { c.on = on; c.n.toggleAttribute('data-on', on); } }
    for (const x of m.nums) {
      let v = valueAt(m.rec.outputs[x.key] || [], scan);
      // The tank's recorded test ends by writing out-of-range raw values. Show those as a dash, not a level.
      const text = x.key === 'level_hmi' ? (v > 1000 ? '–' : String(v)) : x.key === 'PUB_CURRENT_FLOOR' ? (v ? String(v) : '–') : String(v);
      if (text !== x.v) { x.v = text; x.n.textContent = text; }
    }
  }
  return {
    // still: show one fixed moment; otherwise play every recording in its own loop
    draw(now, still) {
      if (still) { if (!held) { held = now; for (const m of machines) show(m, Math.floor(m.rec.scans * STILL_AT)); } return; }
      if (held) { t0 += now - held; held = 0; }
      if (now - shownAt < STEP_MS) return;
      shownAt = now;
      for (const m of machines) show(m, Math.floor((now - t0) / m.rec.scan_ms) % m.rec.scans);
    },
  };
}
