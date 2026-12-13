// FACTS.md F3. The sorted times and the QNX 8.0 run come from data/terminations.js.
// The half-millisecond cutoff is the one used for the F3 count in that file.
// Raw records: docs/evidence/close-path-2026-12-04.txt, docs/evidence/close-path-set-host-quiet,
// docs/evidence/close-path-set-host-busy, docs/evidence/close-path-host-busy,
// docs/evidence/close-path-ab and docs/evidence/gate-open-latch.
export { TERMINATIONS_MS } from '../../data/terminations.js';
export const PLATFORM = 'QNX 8.0';
export const DETAIL_MS = 0.5;

// FACTS.md F8. Period of the program in the recorded runs, also used in js/line.js.
export const SCAN_MS = 10;
