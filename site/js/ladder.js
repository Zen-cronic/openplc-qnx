// The ladder program as rungs. Wires and contacts follow the values the replay computes each 10 ms scan.
// gate_position and gate_time, rung for rung as in editor-projects/ldgen.py.
import { L, fixed } from './lang.js';

const h = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
const on = (n, v) => { if (n._on !== v) { n._on = v; n.toggleAttribute('data-on', v); } };
const put = (n, t) => { if (n._t !== t) { n._t = t; n.textContent = t; } };
const FLASH = 320;   // one scan is 10 ms, too short to see, so a pulse stays lit this long

const pulse = (l, at) => l.t - at < FLASH && l.t >= at;
const num = v => v.toLocaleString('en-US');
const RUNGS = {
  motor: { why: L('The belt runs while the run switch is on.', 'Le convoyeur tourne tant que l’interrupteur de marche est fermé.'), parts: [['contact', L('Run switch', 'Interrupteur'), l => l.v.Run], ['coil', L('Motor', 'Moteur'), l => l.v.Run]] },
  arrive: { why: L('A box breaks the arrival beam. Start tracking it.', 'Une boîte coupe le faisceau d’arrivée. Commencer à la suivre.'), parts: [['contact', L('Arrival beam', 'Cellule d’arrivée'), l => pulse(l, l.v.edgeAt), 'P'], ['coil', L('Tracking', 'Suivi'), l => pulse(l, l.v.edgeAt), 'S']] },
  queue: { why: L('A box breaks the arrival beam. Queue where the belt will be 300 mm on.', 'Une boîte coupe le faisceau d’arrivée. Mettre en file la position du convoyeur 300\u00a0mm plus loin.'), parts: [['contact', L('Arrival beam', 'Cellule d’arrivée'), l => pulse(l, l.v.edgeAt), 'P'], ['block', l => `${L('Queued in slot', 'En file, case')} ${l.v.slot + 1}`, l => pulse(l, l.v.edgeAt)]] },
  back: { why: L('Then move the back of the queue on by one slot.', 'Puis avancer la fin de la file d’une case.'), parts: [['contact', L('Arrival beam', 'Cellule d’arrivée'), l => pulse(l, l.v.edgeAt), 'P'], ['block', l => `${L('Next free slot', 'Case libre')} ${l.v.Head + 1}`, l => pulse(l, l.v.edgeAt)]] },
  tracked: { why: L('A box is tracked while the queue is not empty.', 'Une boîte est suivie tant que la file n’est pas vide.'), always: l => l.v.Tracking, parts: [['block', l => `${(l.v.Head - l.v.Tail + 16) % 16} ${L('in the queue', 'en file')}`, l => true], ['coil', L('Tracking', 'Suivi'), l => l.v.Tracking]] },
  front: { why: L('Has the belt reached the place queued for the box at the front?', 'Le convoyeur a-t-il atteint la position en file pour la boîte de tête?'), always: l => l.v.AtGate, parts: [['block', l => l.v.Tracking ? `${Math.max(0, Math.round((l.v.Queue[l.v.Tail] - l.encoder()) * l.c.mm_per_count))} ${L('mm to the gate', 'mm avant le volet')}` : L('No box tracked', 'Aucune boîte suivie'), l => true, l => l.v.Tracking ? 1 - Math.max(0, l.v.Queue[l.v.Tail] - l.encoder()) / 3000 : 0], ['coil', L('At the gate', 'Au volet'), l => l.v.AtGate]] },
  open: { why: L('A tracked box is at the gate. Open it.', 'Une boîte suivie est au volet. L’ouvrir.'), parts: [['contact', L('Tracking', 'Suivi'), l => l.v.Tracking], ['contact', L('At the gate', 'Au volet'), l => l.v.AtGate], ['coil', L('Gate', 'Volet'), l => l.v.Gate]] },
  timer: { why: L('Wait 1.5 s after the beam, then open the gate.', 'Attendre 1,5\u00a0s après la coupure du faisceau, puis ouvrir le volet.'), parts: [['contact', L('Tracking', 'Suivi'), l => l.v.Tracking], ['block', l => `${L('Timer', 'Délai')} ${fixed(Math.max(0, l.v.delay) / 1000, 2)} s`, l => l.v.delay >= 1500, l => l.v.delay / 1500], ['coil', L('Gate', 'Volet'), l => l.v.Gate]] },
  next: { why: L('Keep the gate open for 0.2 s, then move on to the next box in the queue.', 'Garder le volet ouvert 0,2\u00a0s, puis passer à la boîte suivante dans la file.'), parts: [['contact', L('Gate', 'Volet'), l => l.v.Gate || pulse(l, l.v.resetAt)], ['block', l => `${L('Timer', 'Délai')} ${fixed(Math.max(0, l.v.hold) / 1000, 2)} s`, l => pulse(l, l.v.resetAt), l => l.v.hold / 200], ['block', l => `${L('Front slot', 'Case de tête')} ${l.v.Tail + 1}`, l => pulse(l, l.v.resetAt)]] },
  hold: { why: L('Keep the gate open for 0.2 s, then finish with this box.', 'Garder le volet ouvert 0,2\u00a0s, puis terminer avec cette boîte.'), parts: [['contact', L('Gate', 'Volet'), l => l.v.Gate || pulse(l, l.v.resetAt)], ['block', l => `${L('Timer', 'Délai')} ${fixed(Math.max(0, l.v.hold) / 1000, 2)} s`, l => pulse(l, l.v.resetAt), l => l.v.hold / 200], ['coil', L('Tracking', 'Suivi'), l => pulse(l, l.v.resetAt), 'R']] },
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
            put(s.txt, live ? name(line) : i === r.def.parts.findIndex(p => p[0] === 'block') ? L('No program running', 'Aucun programme en marche') : '');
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
          if (r.blocked !== blocked) { r.blocked = blocked; r.li.toggleAttribute('data-blocked', blocked); r.p.textContent = blocked ? L('The program asks for the motor again. The outputs stay off until Start.', 'Le programme demande de nouveau le moteur. Les sorties restent coupées jusqu’à Marche.') : r.def.why; }
        }
      }
    },
  };
}
