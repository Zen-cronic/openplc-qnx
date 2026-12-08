// Two measured records, drawn on canvas: 205 terminations, and 60,347 scans.
import { TERMINATIONS_MS } from '../data/terminations.js';
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = k => k * k * (3 - 2 * k);

function fit(canvas) {
  const r = canvas.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
  return { g, w: r.width, h: r.height, d };
}

// Every termination is a block. Blocks drop in one after another and stack where their time falls.
export function createTimes(canvas) {
  const C = { fg: css('--on-band'), dim: css('--on-band-muted'), line: css('--rule-strong'), you: css('--warn-fill'), red: css('--alarm-fill'), ink: css('--ink') };
  const N = TERMINATIONS_MS.length, order = TERMINATIONS_MS.map((_, i) => (i * 83) % N);   // drop order: spread over the range
  const rank = []; order.forEach((i, k) => { rank[i] = k; });
  const yours = new Set();
  let box = null, lay = {}, range = 'scan', from = 'scan', t0 = -1e9, dropAt = null, dirty = true, hover = -1, done = false;
  const PAD = { l: 2, r: 2, t: 26, b: 40 };
  function layout() {
    box = fit(canvas);
    const W = box.w - PAD.l - PAD.r, H = box.h - PAD.t - PAD.b;
    const make = (max, bin, gap) => {
      const bw = W * bin / max, count = {}, tall = {};
      for (const v of TERMINATIONS_MS) { const b = Math.floor(v / bin + 1e-9); tall[b] = (tall[b] || 0) + 1; }
      const bh = Math.min(bw * 1.1, (H - 8) / Math.max(...Object.values(tall)));
      return TERMINATIONS_MS.map(v => { const b = Math.floor(v / bin + 1e-9), k = count[b] = (count[b] || 0) + 1; return { x: PAD.l + b * bw, y: PAD.t + H - k * bh, w: Math.max(1.5, bw - gap), h: Math.max(1.5, bh - Math.min(gap, bh * 0.3)) }; });
    };
    const narrow = W < 600;
    lay = { scan: make(10, narrow ? 0.1 : 0.05, 1), detail: make(0.5, narrow ? 0.02 : 0.01, narrow ? 2 : 3) };
    dirty = true;
  }
  const MED = 0.151;
  function axis(g, r, a) {
    if (a <= 0.01) return;
    const W = box.w - PAD.l - PAD.r, base = box.h - PAD.b, max = r === 'scan' ? 10 : 0.5, step = r === 'scan' ? (W < 600 ? 2 : 1) : 0.1;
    g.globalAlpha = a; g.font = '15px "B612"'; g.lineWidth = 1;
    for (let v = 0; v <= max + 1e-9; v += step) {
      const x = PAD.l + W * v / max; g.strokeStyle = C.line; g.beginPath(); g.moveTo(x, PAD.t); g.lineTo(x, base); g.stroke();
      g.fillStyle = C.dim; g.textAlign = v === 0 ? 'left' : v > max - 1e-6 ? 'right' : 'center'; g.fillText(`${+v.toFixed(1)} ms`, x, base + 24);
    }
    const mx = PAD.l + W * MED / max; g.font = '700 19px "Barlow Semi Condensed"'; g.textAlign = 'left'; g.fillStyle = C.fg;
    if (r === 'detail') { g.strokeStyle = C.fg; g.lineWidth = 2; g.beginPath(); g.moveTo(mx, PAD.t - 18); g.lineTo(mx, base); g.stroke(); g.fillText('Median 0.151 ms', mx + 10, PAD.t - 4); g.textAlign = 'right'; g.fillText(W < 600 ? '4 took longer' : 'Four took longer, 2.1 to 4.09 ms', box.w - PAD.r - 8, base - 34); }
    else {
      g.fillText('201 of 205 in the first 0.5 ms', PAD.l + W * 0.062, PAD.t + (base - PAD.t) * 0.34);
      g.textAlign = 'center'; g.fillText('Slowest, 4.09 ms', PAD.l + W * 0.4091, base - 26);
      g.textAlign = 'right'; g.fillText('Next scan', box.w - PAD.r - 8, PAD.t + 18);
    }
    g.globalAlpha = 1;
  }
  canvas.addEventListener('pointermove', e => {
    if (!box) return;
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = -1, d = 196;
    lay[range].forEach((p, i) => { const q = (p.x + p.w / 2 - x) ** 2 + (p.y + p.h / 2 - y) ** 2; if (q < d) { d = q; best = i; } });
    if (best !== hover) { hover = best; dirty = true; }
  });
  canvas.addEventListener('pointerleave', () => { hover = -1; dirty = true; });
  return {
    layout,
    setRange(r, now, still) { if (r === range) return; from = range; range = r; t0 = still ? -1e9 : now; dirty = true; },
    mark(i) { yours.add(i); dirty = true; },
    draw(now, still) {
      if (!box) layout();
      if (dropAt === null) dropAt = still ? -1e9 : now;
      const dropping = now - dropAt < 2700, k = clamp((now - t0) / 800, 0, 1), moving = k < 1;
      if (!dirty && !dropping && !moving && done) return;
      dirty = false; done = !dropping && !moving;
      const { g, w, h } = box, s = smooth(k), base = h - PAD.b;
      g.clearRect(0, 0, w, h);
      axis(g, range, moving ? clamp(k * 2 - 1, 0, 1) : 1); if (moving) axis(g, from, clamp(1 - k * 2, 0, 1));
      for (let i = 0; i < N; i++) {
        const a = lay[from][i], b = lay[range][i];
        const x = a.x + (b.x - a.x) * s, bw = a.w + (b.w - a.w) * s, bh = a.h + (b.h - a.h) * s; let y = a.y + (b.y - a.y) * s;
        if (x > w) continue;
        if (dropping) { const q = (now - dropAt - rank[i] * 10.5) / 480; if (q <= 0) continue; if (q < 1) y = -bh + (y + bh) * q * q; }
        g.fillStyle = yours.has(i) || i === hover ? C.you : C.fg; g.fillRect(x, y, bw, bh);
      }
      g.fillStyle = C.fg; g.fillRect(0, base, w, 3);
      const tip = hover >= 0 ? hover : yours.size && !moving && !dropping ? [...yours].pop() : -1;
      if (tip >= 0) {
        const p = lay[range][tip], text = hover >= 0 ? `${TERMINATIONS_MS[tip].toFixed(3)} ms` : `Yours, ${TERMINATIONS_MS[tip].toFixed(3)} ms`;
        g.font = '700 18px "Barlow Semi Condensed"'; g.textAlign = 'left'; const tw = g.measureText(text).width + 18, tx = clamp(p.x + p.w + 10, 0, w - tw);
        if (p.x <= w) { g.fillStyle = C.you; g.fillRect(tx, p.y + p.h / 2 - 15, tw, 30); g.fillStyle = C.ink; g.fillText(text, tx + 9, p.y + p.h / 2 + 6); }
      }
    },
  };
}

// 60,347 scans, one mark each, written in the order they ran. The run had no late scan, so none is yellow.
const SCANS = 60347, WRITE_MS = 5200;
export function createScans(canvas) {
  const C = { mark: css('--on-band-muted'), head: css('--box') };
  let g, cols, rows, p, m, written = 0, t0 = null, finished = false, width = 0;
  function layout() {
    const w = canvas.parentElement.clientWidth - 2 * parseFloat(getComputedStyle(canvas.parentElement).paddingLeft);
    if (w === width) return; width = w;
    const d = Math.min(2, window.devicePixelRatio || 1), W = Math.round(w * d);
    p = Math.max(2, Math.round((w < 600 ? 1.5 : w < 1100 ? 2.5 : 3) * d)); m = Math.max(1, Math.round(p * 0.55));
    cols = Math.floor(W / p); rows = Math.ceil(SCANS / cols);
    canvas.width = cols * p; canvas.height = rows * p; canvas.style.height = `${rows * p * w / (cols * p)}px`;
    g = canvas.getContext('2d'); const was = written; written = 0; if (was) write(was);
  }
  function write(to) {
    g.fillStyle = C.mark;
    for (; written < to; written++) g.fillRect((written % cols) * p, Math.floor(written / cols) * p, m, m + (p > 3 ? 1 : 0));
  }
  return {
    layout,
    draw(now, still) {
      if (!g) layout();
      if (finished) return;
      if (t0 === null) t0 = now;
      const k = still ? 1 : clamp((now - t0) / WRITE_MS, 0, 1), to = Math.floor(SCANS * k), y = Math.floor(written / cols) * p;
      g.clearRect(0, y, canvas.width, p * 3); written = Math.floor(written / cols) * cols;
      write(to);
      if (k < 1) { g.fillStyle = C.head; g.fillRect(0, Math.floor(to / cols) * p + p, canvas.width, Math.max(2, p >> 1)); } else finished = true;
    },
  };
}
