// The line drawn flat, seen from above, to the same scale as the operator screen.
const NS = 'http://www.w3.org/2000/svg';
const el = (p, name, a = {}, text) => { const n = document.createElementNS(NS, name); for (const k in a) n.setAttribute(k, a[k]); if (text != null) n.textContent = text; p.appendChild(n); return n; };
let uid = 0;

// compact leaves out the names and the scale, for the small copies lower on the page.
export function createPlan(root, line, compact = false) {
  const c = line.rec.config, G = c.sensor_to_gate_mm, X0 = -c.infeed_mm, X1 = c.belt_len_mm, id = `plan${uid++}`;
  const svg = el(root, 'svg', { viewBox: compact ? `${X0 - 10} -10 ${X1 - X0 + 20} 182` : '-112 -62 704 292', ...(compact ? { 'aria-hidden': 'true' } : { role: 'img', 'aria-label': 'The conveyor from above: arrival beam, gate, bin and belt end.' }) });
  const defs = el(svg, 'defs');
  const cp = el(defs, 'clipPath', { id: `${id}c` }); el(cp, 'rect', { x: X0, y: 0, width: X1 - X0, height: 84 });
  const rails = el(svg, 'rect', { x: X0 - 8, y: -8, width: X1 - X0 + 16, height: 100, rx: 3, stroke: 'var(--rule-strong)', 'stroke-width': 2 });   // turns red or blue while the outputs are off
  const belt = el(svg, 'g', { 'clip-path': `url(#${id}c)` });
  el(belt, 'rect', { x: X0, y: 0, width: X1 - X0, height: 84, fill: 'var(--belt-dark)' });
  const marks = el(belt, 'g');
  for (let x = X0 - 50; x < X1 + 50; x += 50) el(marks, 'rect', { x, y: 0, width: 3, height: 84, fill: 'var(--belt-dark-line)' });
  el(belt, 'rect', { x: G, y: 0, width: c.divert_window_mm, height: 84, fill: 'var(--belt-dark-line)', opacity: 0.6 });
  // Bin
  el(svg, 'path', { d: `M${G - 28} 93V168H${G + 100}V93`, fill: 'var(--panel-2)', stroke: 'var(--rule-strong)', 'stroke-width': 3 });
  if (!compact) el(svg, 'text', { x: G + 110, y: 134 }, 'Diverted');
  // Scale
  if (!compact) el(svg, 'path', { d: `M0 190H500${[0, 100, 200, 300, 400, 500].map(x => `M${x} 190v9`).join('')}`, stroke: 'var(--ink)', 'stroke-width': 2, fill: 'none' });
  if (!compact) for (const x of [0, 100, 200, 300, 400, 500]) el(svg, 'text', { x, y: 217, 'text-anchor': 'middle' }, x === 500 ? '500 mm' : x);
  const beam = (x, label) => {
    if (!compact) el(svg, 'text', { x, y: -36, 'text-anchor': 'middle' }, label);
    if (!compact) el(svg, 'rect', { x: x - 7, y: -26, width: 14, height: 12, fill: 'var(--box)', stroke: 'var(--ink)', 'stroke-width': 2.5 });
    return el(svg, 'line', { x1: x, x2: x, y1: -7, y2: 84, stroke: 'var(--box)', 'stroke-width': 2, 'stroke-dasharray': '5 5' });
  };
  const rays = [[0, beam(0, 'Arrival beam')], [G, beam(G, 'Gate beam')]];
  const boxes = el(svg, 'g');
  const gate = el(svg, 'g'); el(gate, 'rect', { x: 0, y: -4, width: 100, height: 11, rx: 2, fill: 'var(--box)', stroke: 'var(--ink)', 'stroke-width': 2.5 }); el(gate, 'circle', { r: 10, fill: 'var(--ink)' });
  const pool = new Map();
  let angle = 0;
  const LOOK = { pending: ['--box', '--on-box'], passed: ['--box', '--on-box'], diverted: ['--ink', '--on-ink'], missed: ['--warn-fill', '--on-box'] };
  return {
    draw(now, dt, still) {
      marks.setAttribute('transform', `translate(${(line.pos % 50).toFixed(2)} 0)`);
      rails.style.fill = line.phase === 'safe' ? 'var(--alarm-fill)' : line.phase === 'waiting' ? 'var(--info-fill)' : 'var(--panel)';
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
