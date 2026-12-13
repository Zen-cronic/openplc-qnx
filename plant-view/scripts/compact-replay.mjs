// Writes a small copy of Conveyor 1's recorded run for the plant: one row per state document, only the fields the
// plant draws, and the operator-screen words for each moment computed once here with the floor's own word rules
// (site/floor/plant3d-words.js). Usage: node scripts/compact-replay.mjs <floor-tour.json> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const [src, out, wordsJs] = process.argv.slice(2);
const rec = JSON.parse(readFileSync(src, 'utf8'));
const { createWords } = await import(pathToFileURL(resolve(wordsJs ?? '../site/floor/plant3d-words.js')).href);
const words = createWords(rec.config, { gate_time: 'Gate on timer', gate_position: 'Gate on encoder' });
const t0 = rec.events[0].t_ms, table = [], index = new Map();
const wordId = w => { const key = JSON.stringify(w); if (!index.has(key)) { index.set(key, table.length); table.push(w); } return index.get(key); };
const frames = rec.events.map(s => {
  const w = words.wordsFor(s);
  const level = w.level;
  return [
    s.t_ms - t0, Math.round(s.belt.pos_mm * 10) / 10, s.belt.running ? 1 : 0, s.gate.cmd === 'divert' ? 1 : 0,
    wordId({ level, word: w.word, line: w.line, steps: w.steps }),
    s.boxes.map(b => [b.id, Math.round(b.pos_mm * 10) / 10, b.lane === 'belt' ? 0 : 1, b.result === 'pending' ? 0 : b.result === 'diverted' ? 1 : 2]),
  ];
});
writeFileSync(out, JSON.stringify({
  about: 'Conveyor 1, recorded on QNX 8.0 in a VM. Compacted from floor-tour.json by plant-view/scripts/compact-replay.mjs.',
  recorded_at: rec.recorded_at, commit: rec.commit, terminate: rec.terminate, config: rec.config,
  columns: ['t_ms', 'belt_mm', 'running', 'gate_open', 'words', 'boxes[id,pos_mm,lane,result]'],
  words: table, frames,
}));
console.log(`${frames.length} frames, ${table.length} word sets, ${(rec.events.at(-1).t_ms - t0) / 1000} s`);
