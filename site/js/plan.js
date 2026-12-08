// The line drawn flat, seen from above, to the same scale as the operator screen.
const NS = 'http://www.w3.org/2000/svg';
const el = (p, name, a = {}, text) => { const n = document.createElementNS(NS, name); for (const k in a) n.setAttribute(k, a[k]); if (text != null) n.textContent = text; p.appendChild(n); return n; };
let uid = 0;

export function createPlan(root, line) {
  const c = line.rec.config, G = c.sensor_to_gate_mm, X0 = -c.infeed_mm, X1 = c.belt_len_mm, id = `hatch${uid++}`;
  const svg = el(root, 'svg', { viewBox: '-112 -62 704 292', role: 'img', 'aria-label': 'The conveyor from above: arrival beam, gate, bin and belt end.' });
  const defs = el(svg, 'defs');
  const cp = el(defs, 'clipPath', { id: `${id}c` }); el(cp, 'rect', { x: X0, y: 0, width: X1 - X0, height: 84 });
  const pat = el(defs, 'pattern', { id, width: 14, height: 14, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }); el(pat, 'rect', { width: 4, height: 14, fill: 'var(--alarm-fill)' });
  el(svg, 'rect', { x: X0 - 6, y: -5, width: X1 - X0 + 12, height: 94, fill: 'var(--rule-strong)' });
  const belt = el(svg, 'g', { 'clip-path': `url(#${id}c)` });
  el(belt, 'rect', { x: X0, y: 0, width: X1 - X0, height: 84, fill: 'var(--belt)' });
  const marks = el(belt, 'g');
  for (let x = X0 - 50; x < X1 + 50; x += 50) el(marks, 'rect', { x, y: 0, width: 3, height: 84, fill: 'var(--belt-line)' });
  el(belt, 'rect', { x: G, y: 0, width: c.divert_window_mm, height: 84, fill: 'var(--rule)', opacity: 0.7 });
  const hatch = el(belt, 'rect', { x: X0, y: 0, width: X1 - X0, height: 84, fill: `url(#${id})`, opacity: 0.8 });
  // Bin
  el(svg, 'path', { d: `M${G - 28} 89V168H${G + 100}V89`, fill: 'var(--panel-2)', stroke: 'var(--rule-strong)', 'stroke-width': 3 });
  el(svg, 'text', { x: G + 110, y: 134 }, 'Diverted');
  // Scale
  el(svg, 'path', { d: `M0 190H500${[0, 100, 200, 300, 400, 500].map(x => `M${x} 190v9`).join('')}`, stroke: 'var(--ink)', 'stroke-width': 2, fill: 'none' });
  for (const x of [0, 100, 200, 300, 400, 500]) el(svg, 'text', { x, y: 217, 'text-anchor': 'middle' }, x === 500 ? '500 mm' : x);
  const beam = (x, label) => {
    el(svg, 'text', { x, y: -36, 'text-anchor': 'middle' }, label);
    el(svg, 'rect', { x: x - 7, y: -26, width: 14, height: 12, fill: 'var(--box)', stroke: 'var(--ink)', 'stroke-width': 2.5 });
    return el(svg, 'line', { x1: x, x2: x, y1: -14, y2: 96, stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-dasharray': '5 5' });
  };
  const rays = [[0, beam(0, 'Arrival beam')], [G, beam(G, 'Gate beam')]];
  const boxes = el(svg, 'g');
  const gate = el(svg, 'g'); el(gate, 'rect', { x: 0, y: -4, width: 100, height: 9, rx: 2, fill: 'var(--ink)' }); el(gate, 'circle', { r: 9, fill: 'var(--ink)' });
  const flag = el(svg, 'g'); el(flag, 'path', { d: 'M0 172v16', stroke: 'var(--alarm-fill)', 'stroke-width': 0 });
  const pool = new Map();
  let angle = 0;
  const LOOK = { pending: ['--box', '--ink'], passed: ['--box', '--ink'], diverted: ['--ink', '--box'], missed: ['--warn-fill', '--ink'] };
  return {
    draw(now, dt, still) {
      marks.setAttribute('transform', `translate(${(line.pos % 50).toFixed(2)} 0)`);
      hatch.style.display = line.phase === 'safe' ? '' : 'none';
      const want = line.gate ? 46 : 0, d = 46 * dt / 90;
      angle = still ? want : want > angle ? Math.min(want, angle + d) : Math.max(want, angle - d);
      gate.setAttribute('transform', `translate(${G - 45} 4) rotate(${angle.toFixed(1)})`);
      for (const [x, r] of rays) { const hit = line.beam(x); r.setAttribute('stroke-width', hit ? 5 : 2); r.setAttribute('stroke-dasharray', hit ? 'none' : '5 5'); }
      const shown = new Set(), bin = line.boxes.filter(b => b.lane === 'chute').slice(-2);
      for (const b of line.boxes) {
        const slot = bin.indexOf(b);
        if (b.lane === 'off_end' && (still || line.t - b.leftAt > 250)) continue;
        if (b.lane === 'chute' && slot < 0) continue;
        shown.add(b.id);
        let n = pool.get(b.id);
        if (!n) { n = el(boxes, 'g'); n.r = el(n, 'rect', { x: 0, y: 0, width: c.box_len_mm, height: 40, rx: 2, stroke: 'var(--ink)', 'stroke-width': 2.5 }); n.n = el(n, 'text', { x: c.box_len_mm / 2, y: 28.5, class: 'num' }, b.id); pool.set(b.id, n); }
        if (n.look !== b.result) { n.look = b.result; n.r.style.fill = `var(${LOOK[b.result][0]})`; n.n.style.fill = `var(${LOOK[b.result][1]})`; }
        let x = b.pos - c.box_len_mm, y = 22;
        if (b.lane === 'chute') {
          const k = still ? 1 : Math.min(1, (now - (n.t0 ??= now)) / 320), tx = G - 16 + (bin.length > 1 ? slot : 0) * 56;
          n.x = n.x == null || k < 1 ? x + (tx - x) * k : n.x + (tx - n.x) * Math.min(1, dt / 60);
          x = still ? tx : n.x; y = 22 + (106 - 22) * k;
        }
        n.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      }
      for (const [k, n] of pool) if (!shown.has(k)) { n.remove(); pool.delete(k); }
    },
  };
}
