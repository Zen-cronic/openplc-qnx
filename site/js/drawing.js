// The line drawn flat, seen from above, like a sheet of a machine drawing: belt, arrival beam, gate, bin and motor.
// Blue marks what is energised: a broken beam, an open gate, a running motor. It follows the one replayed line.
import { L } from './lang.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (p, name, a = {}, text) => { const n = document.createElementNS(NS, name); for (const k in a) n.setAttribute(k, a[k]); if (text != null) n.textContent = text; p.appendChild(n); return n; };
let uid = 0;

// compact: no labels and a shallower bin, for the first screen's Conveyor 1 rung
export function createDrawing(root, line, compact = false) {
  const c = line.rec.config, G = c.sensor_to_gate_mm, X0 = -c.infeed_mm, X1 = c.belt_len_mm, id = `dr${uid++}`;
  const BIN = compact ? 128 : 168, MX = X1 + 46;
  const svg = el(root, 'svg', compact
    ? { viewBox: `${X0 - 12} -14 660 150`, 'aria-hidden': 'true' }
    : { viewBox: '-130 -86 760 330', role: 'img', 'aria-label': L('The conveyor from above: the arrival beam, the gate 300 mm further on, the bin the gate pushes boxes into, and the motor.', 'Le convoyeur vu de dessus\u00a0: la cellule d’arrivée, le volet 300\u00a0mm plus loin, le bac où le volet pousse les boîtes, et le moteur.') });
  const cp = el(el(svg, 'defs'), 'clipPath', { id: `${id}c` }); el(cp, 'rect', { x: X0, y: 0, width: X1 - X0, height: 84 });
  const ink = 'var(--ink)', power = 'var(--power)';
  // Belt and frame
  const belt = el(svg, 'g', { 'clip-path': `url(#${id}c)` });
  el(belt, 'rect', { x: X0, y: 0, width: X1 - X0, height: 84, fill: 'var(--sheet-2)' });
  const slats = el(belt, 'g', { stroke: ink, 'stroke-width': 1.5, opacity: 0.35 });
  for (let x = X0 - 50; x < X1 + 50; x += 25) el(slats, 'line', { x1: x, x2: x, y1: 0, y2: 84 });
  el(svg, 'rect', { x: X0 - 8, y: -8, width: X1 - X0 + 16, height: 100, fill: 'none', stroke: ink, 'stroke-width': 2.5 });
  el(svg, 'rect', { x: G, y: 0, width: c.divert_window_mm, height: 84, fill: power, opacity: 0.1 });
  // Bin, open on the belt side
  el(svg, 'path', { d: `M${G - 28} 93V${BIN}H${G + 100}V93`, fill: 'none', stroke: ink, 'stroke-width': 2.5 });
  // Motor: the drawing symbol, a circle with an M, on a shaft at the belt end
  el(svg, 'line', { x1: X1 + 8, x2: MX - 22, y1: 42, y2: 42, stroke: ink, 'stroke-width': 4 });
  const motor = el(svg, 'circle', { cx: MX, cy: 42, r: 22, stroke: ink, 'stroke-width': 2.5 });
  const mText = el(svg, 'text', { x: MX, y: 50, 'text-anchor': 'middle', class: 'num', style: 'font-size:24px' }, 'M');
  // Beams
  const beam = x => {
    el(svg, 'rect', { x: x - 7, y: -24, width: 14, height: 12, fill: 'var(--sheet)', stroke: ink, 'stroke-width': 2.5 });
    return el(svg, 'line', { x1: x, x2: x, y1: -10, y2: 92, stroke: ink, 'stroke-width': 1.5, 'stroke-dasharray': '4 5' });
  };
  const rays = [[0, beam(0)], [G, beam(G)]];
  if (!compact) {
    // Leader-line labels and the one dimension that matters: beam to gate
    const label = (x, y, y2, text, anchor = 'middle') => { el(svg, 'line', { x1: x, x2: x, y1: y + 6, y2, stroke: ink, 'stroke-width': 1.2 }); el(svg, 'text', { x, y, 'text-anchor': anchor }, text); };
    label(-62, -48, -18, L('Arrival beam', 'Cellule d’arrivée')); el(svg, 'line', { x1: -62, x2: -8, y1: -18, y2: -18, stroke: ink, 'stroke-width': 1.2 });
    label(G + 62, -48, -18, L('Gate beam', 'Cellule du volet')); el(svg, 'line', { x1: G + 62, x2: G + 8, y1: -18, y2: -18, stroke: ink, 'stroke-width': 1.2 });
    const dy = -66;
    el(svg, 'path', { d: `M0 ${dy}H${G}M0 ${dy - 9}V${dy + 9}M${G} ${dy - 9}V${dy + 9}M-5 ${dy + 5}L5 ${dy - 5}M${G - 5} ${dy + 5}L${G + 5} ${dy - 5}`, stroke: 'var(--muted)', 'stroke-width': 1.5, fill: 'none' });
    el(svg, 'rect', { x: G / 2 - 34, y: dy - 11, width: 68, height: 20, fill: 'var(--sheet)' });
    el(svg, 'text', { x: G / 2, y: dy + 5, 'text-anchor': 'middle', class: 'dim' }, '300 mm');
    el(svg, 'text', { x: G + 112, y: 140 }, L('Bin', 'Bac'));
    el(svg, 'text', { x: MX, y: 96, 'text-anchor': 'middle' }, L('Motor', 'Moteur'));
    el(svg, 'text', { x: X0, y: 124, class: 'note' }, L('Boxes come in here', 'Les boîtes entrent ici'));
    el(svg, 'text', { x: G - 128, y: 200, class: 'dim note' }, L('The gate pushes a box into the bin', 'Le volet pousse une boîte dans le bac'));
  }
  const boxes = el(svg, 'g');
  // Gate: a pusher arm on a pivot. It swings onto the belt when the gate output is on.
  const gate = el(svg, 'g');
  const arm = el(gate, 'rect', { x: 0, y: -5, width: 100, height: 11, stroke: ink, 'stroke-width': 2.5 });
  el(gate, 'circle', { r: 9, fill: ink });
  const pool = new Map();
  let angle = 0, motorWas = null, gateWas = null;
  const LOOK = { pending: ['var(--sheet)', ink, ''], passed: ['var(--sheet)', ink, ''], diverted: [ink, 'var(--sheet)', ''], missed: ['var(--sheet)', ink, '6 4'] };
  return {
    draw(now, dt, still) {
      slats.setAttribute('transform', `translate(${(line.pos % 25).toFixed(2)} 0)`);
      if (motorWas !== line.motor) { motorWas = line.motor; motor.setAttribute('fill', line.motor ? 'var(--power)' : 'var(--sheet)'); mText.style.fill = line.motor ? 'var(--on-power)' : 'var(--ink)'; }
      if (gateWas !== line.gate) { gateWas = line.gate; arm.setAttribute('fill', line.gate ? 'var(--power)' : 'var(--sheet)'); }
      const want = line.gate ? 46 : 0, d = 46 * dt / 90;
      angle = still ? want : want > angle ? Math.min(want, angle + d) : Math.max(want, angle - d);
      gate.setAttribute('transform', `translate(${G - 45} 4) rotate(${angle.toFixed(1)})`);
      for (const [x, r] of rays) {
        const hit = line.beam(x);
        if (r.hit !== hit) { r.hit = hit; r.setAttribute('stroke', hit ? 'var(--power)' : 'var(--ink)'); r.setAttribute('stroke-width', hit ? 5 : 1.5); r.setAttribute('stroke-dasharray', hit ? 'none' : '4 5'); }
      }
      const shown = new Set(), bin = line.boxes.filter(b => b.lane === 'chute').slice(-2);
      for (const b of line.boxes) {
        const slot = bin.indexOf(b);
        if (b.lane === 'off_end' && (still || line.t - b.leftAt > 250)) continue;
        if (b.lane === 'chute' && slot < 0) continue;
        shown.add(b.id);
        let n = pool.get(b.id);
        if (!n) { n = el(boxes, 'g'); n.r = el(n, 'rect', { x: 0, y: 0, width: c.box_len_mm, height: 40, 'stroke-width': 2.5 }); n.n = el(n, 'text', { x: c.box_len_mm / 2, y: 30, class: 'num' }, b.id); pool.set(b.id, n); }
        if (n.look !== b.result) { n.look = b.result; const [f, s, dash] = LOOK[b.result]; n.r.setAttribute('fill', f); n.r.setAttribute('stroke', 'var(--ink)'); n.r.setAttribute('stroke-dasharray', dash); n.n.style.fill = s; }
        let x = b.pos - c.box_len_mm, y = 22;
        const binY = compact ? 88 : 108;
        if (b.lane === 'chute') {
          const k = still ? 1 : Math.min(1, (now - (n.t0 ??= now)) / 320), tx = G - 16 + (bin.length > 1 ? slot : 0) * 56;
          n.x = n.x == null || k < 1 ? x + (tx - x) * k : n.x + (tx - n.x) * Math.min(1, dt / 60);
          x = still ? tx : n.x; y = 22 + (binY - 22) * k;
        }
        n.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      }
      for (const [k, n] of pool) if (!shown.has(k)) { n.remove(); pool.delete(k); }
    },
  };
}
