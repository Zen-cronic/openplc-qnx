// The plant's one entry point. mount(element, options) draws the plant into the element and returns a small API.
// options: base (URL of the recordings folder, by default site/floor/recordings/ next to this bundle), still (start paused), headline (false hides "Click a machine."),
// status (false hides Conveyor 1's state line), lineHref (where "Open the termination demo" goes), onReady,
// onC1 (called with { motor, gate, level, word } when Conveyor 1 changes), film (play the tour once from the start).
// With frame 'hero', clear() returns how far the page's headline reaches into the plant, in pixels, and the resting view fits beside it.
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { conveyorReplay, programReplay } from './replay.js';
import { world } from './world.js';
import { L } from './lang.js';
import css from './plant.css?inline';

const PROGRAMS = ['packaging', 'inspection', 'sorting', 'conveyor', 'startup', 'tank', 'centrifuge', 'garage', 'semaforo', 'elevator'];

export async function mount(el, options = {}) {
  const base = options.base ? new URL(options.base, document.baseURI) : new URL('../floor/recordings/', import.meta.url);
  const get = path => fetch(new URL(path, base)).then(r => { if (!r.ok) throw new Error(`Missing ${path}`); return r.json(); });
  const [data, c1, ...docs] = await Promise.all([
    get(options.cards ?? L('floor-cards.json', 'floor-cards.fr.json')), get(options.conveyor ?? 'conveyor1.json'),
    ...PROGRAMS.map(p => get(`third-party/${p}.json`).catch(() => null)),
  ]);
  const programs = {};
  PROGRAMS.forEach((p, i) => { if (docs[i]) programs[p] = programReplay(docs[i]); });
  world.programs = programs;
  const replay = conveyorReplay(c1);
  if (options.from != null) world.c1Offset = options.from * 1000;
  if (!document.getElementById('plant-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'plant-css', textContent: css }));
  const api = {};
  const root = createRoot(el);
  root.render(<App data={data} replay={replay} programs={programs} opts={{ ...options, api }} />);
  return {
    setStill: s => api.setStill?.(s),
    select: id => api.select?.(id),
    unmount: () => root.unmount(),
  };
}
