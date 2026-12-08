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
  const C = { fg: css('--on-band'), dim: css('--on-band-muted'), line: css('--rule-strong'), you: css('--warn-fill'), red: css('--alarm-fill'), ink: css('--ink'), ground: css('--band') };
  const N = TERMINATIONS_MS.length, order = TERMINATIONS_MS.map((_, i) => (i * 83) % N);   // drop order: spread over the range
  const rank = []; order.forEach((i, k) => { rank[i] = k; });
  let yours = -1;   // the time the visitor's last termination showed
  let box = null, lay = {}, range = 'scan', from = 'scan', t0 = -1e9, dropAt = null, dirty = true, hover = -1, done = false;
  const PAD = { l: 2, r: 2, t: 70, b: 40 };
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
  const DISPLAY = '700 19px "Barlow Semi Condensed"';
  // A label on its own ground, so grid lines stop behind it
  function note(g, text, x, y, align = 'left') {
    g.font = DISPLAY; g.textAlign = align; const w = g.measureText(text).width, x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
    g.fillStyle = C.ground; g.fillRect(x0 - 6, y - 18, w + 12, 25); g.fillStyle = C.fg; g.fillText(text, x, y);
  }
  function median(g) {
    const W = box.w - PAD.l - PAD.r, x = PAD.l + W * MED / 0.5, left = W >= 600;
    note(g, 'Median 0.151 ms', left ? x - 10 : x + 10, PAD.t - 9, left ? 'right' : 'left');
  }
  function axis(g, r, a) {
    if (a <= 0.01) return;
    const W = box.w - PAD.l - PAD.r, base = box.h - PAD.b, max = r === 'scan' ? 10 : 0.5, narrow = W < 600, step = r === 'scan' ? (narrow ? 2 : 1) : 0.1;
    g.globalAlpha = a; g.lineWidth = 1;
    for (let v = 0; v <= max + 1e-9; v += step) {
      const x = PAD.l + W * v / max; g.strokeStyle = C.line; g.beginPath(); g.moveTo(x, PAD.t); g.lineTo(x, base); g.stroke();
      if (narrow && (v === 8 || Math.abs(v - 0.4) < 1e-6)) continue;
      g.font = '15px "B612"'; g.fillStyle = C.dim; g.textAlign = v === 0 ? 'left' : v > max - 1e-6 ? 'right' : 'center'; g.fillText(`${+v.toFixed(1)} ms`, x, base + 24);
    }
    g.strokeStyle = C.fg; g.lineWidth = 2;
    if (r === 'detail') {
      const x = PAD.l + W * MED / max;
      g.beginPath(); g.moveTo(x, PAD.t - 24); g.lineTo(x, PAD.t); g.moveTo(x, base + 3); g.lineTo(x, base + 9); g.stroke();
      median(g); note(g, narrow ? '4 took longer' : 'Four took longer, 2.1 to 4.09 ms', box.w - PAD.r, narrow ? PAD.t + 30 : PAD.t - 9, 'right');
    } else {
      const x = PAD.l + W * 0.05;
      g.beginPath(); g.moveTo(PAD.l + 1, PAD.t - 4); g.lineTo(PAD.l + 1, PAD.t - 13); g.lineTo(x, PAD.t - 13); g.lineTo(x, PAD.t - 4); g.stroke();
      note(g, '201 of 205 in the first 0.5 ms', x + 12, PAD.t - 7);
      const sx = PAD.l + W * 0.4091; g.beginPath(); g.moveTo(sx, base - 10); g.lineTo(sx, base - 26); g.stroke(); note(g, 'Slowest, 4.09 ms', sx, base - 34, 'center');
      if (!narrow) note(g, 'Next scan', box.w - PAD.r, PAD.t - 7, 'right');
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
    mark(i) { yours = i; dirty = true; },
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
        g.fillStyle = i === hover || i === yours ? C.you : C.fg; g.fillRect(x, y, bw, bh);
      }
      g.fillStyle = C.fg; g.fillRect(0, base, w, 3);
      const tip = hover >= 0 ? hover : !moving && !dropping ? yours : -1;
      if (tip >= 0) {
        const p = lay[range][tip], text = hover >= 0 ? `${TERMINATIONS_MS[tip].toFixed(3)} ms` : `Yours, ${TERMINATIONS_MS[tip].toFixed(3)} ms`;
        g.font = '700 18px "Barlow Semi Condensed"'; g.textAlign = 'left'; const tw = g.measureText(text).width + 18, cx = p.x + p.w / 2, tx = clamp(cx - 1, 0, w - tw);
        // The tag stands in its own lane at the top, with a thin line down to its column
        if (p.x <= w) { g.fillStyle = C.you; const top = lay[range].reduce((t, q) => q.x === p.x ? Math.min(t, q.y) : t, p.y) - 3; g.fillRect(cx - 1, 28, 2, Math.max(0, top - 28)); if (top < p.y - 4) g.fillRect(p.x - 3, p.y - 2, p.w + 6, p.h + 4); g.fillRect(tx, 0, tw, 30); g.fillStyle = C.ink; g.fillText(text, tx + 9, 21); if (range === 'detail') median(g); }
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
