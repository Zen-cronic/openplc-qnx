// What each card says. Project and recorded items come from floor-cards.json (every number copied from an evidence
// file). The verdict is the data's own one-line verdict, with a fallback taken from the same rows. Scenery has no rows.
export const SCENERY_VERDICT = 'Scenery. It moves on a loop in your browser, and no PLC drives it.';
const VERDICT = {
  line: 'Terminated 423 times in the 36-hour stop test, and the outputs went safe every time.',
  controller: 'Runs the OpenPLC runtime on QNX 8.0 as its own user, not root.',
  modbus: 'All 541 Modbus reads got an answer while the line ran.',
  access: 'All 13 privilege checks came out as expected.',
  trace: 'Outputs went safe 0.179 ms after the runtime was terminated, in this kernel trace.',
  soak: '423 of 423 terminations passed in 36 hours, with one open finding on late scans.',
};
// Hover line under the name: status in words
export function hoverLine(id, group) {
  if (id === 'line') return 'Replays a recorded QNX 8.0 run';
  if (group === 'project') return 'Record of this project';
  if (group === 'recorded') return 'Replays another person’s program';
  return 'Scenery, no PLC';
}

export function buildItems(data, machines, programs) {
  const items = new Map();
  for (const m of machines) {
    if (m.group === 'scenery') {
      items.set(m.id, { id: m.id, group: 'scenery', name: m.name, kind: m.kind, verdict: SCENERY_VERDICT, rows: [], records: [] });
      continue;
    }
    const src = data.items[m.id];
    if (!src) continue;
    if (m.group === 'recorded') {
      const doc = programs[m.id]?.doc, shared = data.machine_rows;
      const loop = doc ? doc.scans * doc.scan_ms / 1000 : 0;
      items.set(m.id, {
        id: m.id, group: 'recorded', name: src.name || m.name || m.id, kind: src.kind,
        author: doc?.author, licence: doc?.licence,
        verdict: /^[\d,]+ values, 0 wrong$/.test(src.check ?? '') ? `Recorded on QNX 8.0: ${src.check.split(' ')[0]} output values, every one as the program expects.` : shared.verdict,
        rows: [
          ...(doc ? [{ category: 'Program', result: `“${doc.program}” by ${doc.author}, ${doc.licence} licence` }] : []),
          { category: shared.check_category, result: src.check, status: shared.check_status, date: shared.check_date },
          ...(doc ? [{ category: 'On this floor', result: `Outputs recorded on QNX in a separate run from Conveyor 1. Plays in a loop of ${loop < 10 ? loop.toFixed(1) : Math.round(loop)} s.` }] : []),
        ],
        records: shared.records, action: shared.action,
      });
      continue;
    }
    items.set(m.id, { id: m.id, group: 'project', ...src, verdict: src.verdict ?? VERDICT[m.id] ?? '' });
  }
  return items;
}
