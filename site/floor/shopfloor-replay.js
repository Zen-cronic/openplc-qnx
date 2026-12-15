// Floor view: plays one program's recording from hmi/recordings/third-party/ (written by third-party/export.py).
//
// The file holds every output the program set on QNX, as (scan, value) at each change, and the inputs its test set.
// sig(name) is the value at the scan that the time has reached. Nothing is filled in between scans.
export async function loadRecording(program) {
  const res = await fetch(new URL(`recordings/third-party/${program}.json`, import.meta.url));
  if (!res.ok) throw new Error(`no recording of ${program}`);
  return res.json();
}

// The floor and the evidence list share the same record and the same wording.
export async function loadStations() {
  if (document.readyState !== 'complete') await new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
  const res = await fetch(new URL('recordings/stations.json', import.meta.url));
  if (!res.ok) throw new Error('No station recording');
  const { modbus, access, trace, soak } = await res.json();
  return { modbus, access, trace, soak };
}

// The value a change list holds at a scan: the last change at or before it
function valueAt(list, scan) {
  let lo = 0, hi = list.length - 1;
  if (scan < list[0][0]) return 0;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (list[mid][0] <= scan) lo = mid; else hi = mid - 1; }
  return list[lo][1];
}

// Plays scans [from, to) of the recording, over and over, at rate times real speed
export function replayOf(doc, { from = 0, to = doc.scans, rate = 1 } = {}) {
  const series = { ...doc.inputs, ...doc.outputs }, scans = to - from;
  const atScan = i => name => { const list = series[name]; if (!list) throw new Error(`${doc.program} has no signal ${name}`); return valueAt(list, from + i); };
  return {
    doc, scans, scan_ms: doc.scan_ms, span_ms: scans * doc.scan_ms, rate, loop_ms: scans * doc.scan_ms / rate, atScan, from,
    // The scan in the window that time t (ms since the page started playing) has reached
    scanAt: t => { const span = scans * doc.scan_ms, r = t * rate; return Math.min(scans - 1, Math.floor((((r % span) + span) % span) / doc.scan_ms)); },
  };
}
