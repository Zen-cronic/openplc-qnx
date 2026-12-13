// The ladder program as rungs. Wires and contacts follow the values the replay computes each 10 ms scan.
// gate_position and gate_time, rung for rung as in editor-projects/ldgen.py.
const h = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
const on = (n, v) => { if (n._on !== v) { n._on = v; n.toggleAttribute('data-on', v); } };
const put = (n, t) => { if (n._t !== t) { n._t = t; n.textContent = t; } };
const FLASH = 320;   // one scan is 10 ms, too short to see, so a pulse stays lit this long

const pulse = (l, at) => l.t - at < FLASH && l.t >= at;
const num = v => v.toLocaleString('en-US');
const RUNGS = {
  motor: { why: 'The belt runs while the run switch is on.', parts: [['contact', 'Run switch', l => l.v.Run], ['coil', 'Motor', l => l.v.Run]] },
  arrive: { why: 'A box breaks the arrival beam. Start tracking it.', parts: [['contact', 'Arrival beam', l => pulse(l, l.v.edgeAt), 'P'], ['coil', 'Tracking', l => pulse(l, l.v.edgeAt), 'S']] },
  queue: { why: 'A box breaks the arrival beam. Queue where the belt will be 300 mm on.', parts: [['contact', 'Arrival beam', l => pulse(l, l.v.edgeAt), 'P'], ['block', l => `Queued in slot ${l.v.slot + 1}`, l => pulse(l, l.v.edgeAt)]] },
  back: { why: 'Then move the back of the queue on by one slot.', parts: [['contact', 'Arrival beam', l => pulse(l, l.v.edgeAt), 'P'], ['block', l => `Next free slot ${l.v.Head + 1}`, l => pulse(l, l.v.edgeAt)]] },
  tracked: { why: 'A box is tracked while the queue is not empty.', always: l => l.v.Tracking, parts: [['block', l => `${(l.v.Head - l.v.Tail + 16) % 16} in the queue`, l => true], ['coil', 'Tracking', l => l.v.Tracking]] },
  front: { why: 'Has the belt reached the place queued for the box at the front?', always: l => l.v.AtGate, parts: [['block', l => l.v.Tracking ? `${Math.max(0, Math.round((l.v.Queue[l.v.Tail] - l.encoder()) * l.c.mm_per_count))} mm to the gate` : 'No box tracked', l => true, l => l.v.Tracking ? 1 - Math.max(0, l.v.Queue[l.v.Tail] - l.encoder()) / 3000 : 0], ['coil', 'At the gate', l => l.v.AtGate]] },
  open: { why: 'A tracked box is at the gate. Open it.', parts: [['contact', 'Tracking', l => l.v.Tracking], ['contact', 'At the gate', l => l.v.AtGate], ['coil', 'Gate', l => l.v.Gate]] },
  timer: { why: 'Wait 1.5 s after the beam, then open the gate.', parts: [['contact', 'Tracking', l => l.v.Tracking], ['block', l => `Timer ${(Math.max(0, l.v.delay) / 1000).toFixed(2)} s`, l => l.v.delay >= 1500, l => l.v.delay / 1500], ['coil', 'Gate', l => l.v.Gate]] },
  next: { why: 'Keep the gate open for 0.2 s, then move on to the next box in the queue.', parts: [['contact', 'Gate', l => l.v.Gate || pulse(l, l.v.resetAt)], ['block', l => `Timer ${(Math.max(0, l.v.hold) / 1000).toFixed(2)} s`, l => pulse(l, l.v.resetAt), l => l.v.hold / 200], ['block', l => `Front slot ${l.v.Tail + 1}`, l => pulse(l, l.v.resetAt)]] },
  hold: { why: 'Keep the gate open for 0.2 s, then finish with this box.', parts: [['contact', 'Gate', l => l.v.Gate || pulse(l, l.v.resetAt)], ['block', l => `Timer ${(Math.max(0, l.v.hold) / 1000).toFixed(2)} s`, l => pulse(l, l.v.resetAt), l => l.v.hold / 200], ['coil', 'Tracking', l => pulse(l, l.v.resetAt), 'R']] },
};
const PROGRAMS = { gate_position: ['motor', 'queue', 'back', 'tracked', 'front', 'open', 'next'], gate_time: ['motor', 'arrive', 'timer', 'hold'] };

export function createLadder(root, line) {
  let built = '', rungs = [];
  const build = () => {
    if (built) root.style.minHeight = `${root.offsetHeight}px`;   // a shorter program must not move the page
    built = line.program; root.textContent = ''; rungs = [];
    for (const key of PROGRAMS[built]) {
      const def = RUNGS[key], li = h('li', 'rung'), p = h('p', 'rung-why', def.why), row = h('div', 'rung-line');
      const wires = [h('span', 'seg-w')], syms = [];
      row.append(wires[0]);
      for (const [kind, name, , mark] of def.parts) {
        const s = h('span', `sym sym-${kind}`);
        if (kind === 'block') { s.txt = h('span'); s.bar = h('u'); s.append(s.txt, s.bar); } else s.append(h('b', '', name), h('i', '', typeof mark === 'string' ? mark : ''));
        syms.push(s); const w = h('span', 'seg-w'); wires.push(w); row.append(s, w);
      }
      li.append(p, row); root.append(li); rungs.push({ key, def, li, p, wires, syms });
    }
  };
  build();
  return {
    relax() { root.style.minHeight = ''; },
    draw() {
      if (built !== line.program) build();
      const live = line.scanning;
      root.style.setProperty('--flow', `${(line.pos * 0.6 % 24).toFixed(1)}px`);
      for (const r of rungs) {
        let power = live;
        on(r.wires[0], power);
        r.def.parts.forEach(([kind, name, test, extra], i) => {
          const s = r.syms[i], v = live && test(line);
          if (kind === 'block') {
            put(s.txt, live ? name(line) : i === r.def.parts.findIndex(p => p[0] === 'block') ? 'No program running' : '');
            s.bar.style.setProperty('--k', live && typeof extra === 'function' ? Math.min(1, Math.max(0, extra(line))).toFixed(3) : 0);
          }
          power = kind === 'coil' && !r.def.always ? power : power && v;
          on(s, kind === 'coil' ? live && v : v);
          if (r.def.always && i === 0) power = live && r.def.always(line);
          on(r.wires[i + 1], power);
        });
        on(r.li, r.syms[r.syms.length - 1]._on);
        if (r.key === 'motor') {
          const blocked = line.phase === 'waiting';
          if (r.blocked !== blocked) { r.blocked = blocked; r.li.toggleAttribute('data-blocked', blocked); r.p.textContent = blocked ? 'The program asks for the motor again. The outputs stay off until Start.' : r.def.why; }
        }
      }
    },
  };
}
