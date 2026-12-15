// The sorting line as the page replays it. One instance drives every moving part of the page.
// Its geometry, belt speed and restart times are read from the payloads recorded on the QNX virtual machine
// (data/recorded/). The belt moves in the plant's 1 ms ticks and the ladder program is scanned every 10 ms,
// with the same rungs as editor-projects/ (gate_position and gate_time). It is a replay, not a controller.

const LAST = a => a[a.length - 1];

// Config and restart times from the recorded payloads
export async function loadRecording(base = new URL('../data/recorded/', import.meta.url)) {
  const get = n => fetch(new URL(`plant3d-${n}.json`, base)).then(r => { if (!r.ok) throw new Error(`${n}: ${r.status}`); return r.json(); });
  const [config, running, waiting] = await Promise.all([get('config'), get('running'), get('waiting')]);
  const when = re => LAST(waiting.events.filter(e => re.test(e.text))).t_ms;
  const closed = when(/link to \/dev\/plc closed/);
  return {
    config, running,
    restart: { scanning: when(/PLC running program/) - closed, waiting: when(/until Start\.$/) - closed },
    nextBoxAfterMs: running.events.find(e => /Box 2 placed/.test(e.text)).t_ms - running.events.find(e => /Box 1 diverted/.test(e.text)).t_ms,
  };
}

// The same numbers, for a page opened without a server
export const RECORDED_FALLBACK = {
  config: { sensor_to_gate_mm: 300, divert_window_mm: 20, box_len_mm: 40, belt_len_mm: 530, mm_per_count: 0.1, nominal_speed_mm_s: 200, box_start_mm: -20, infeed_mm: 100 },
  running: { belt: { pos_mm: 1532.8 }, boxes: [{ id: 1, result: 'diverted', lane: 'chute', pos_mm: 301, fired_at_mm: 301 }, { id: 2, result: 'pending', lane: 'belt', pos_mm: 121.1, fired_at_mm: null }] },
  restart: { scanning: 1710, waiting: 1714 },
  nextBoxAfterMs: 301,
};

// config/line.conf
const SLOW_AT_MM = 150, SLOW_MM_S = 100, GATE_HOLD_MS = 200, SCAN_MS = 10, TIMER_MS = 1500;
// gate_position's queue of gate positions, Queue : ARRAY [0..15] OF UDINT
const QLEN = 16;
// The scan pause of a program change, as logged in docs/evidence/demo-sim-5-runs.txt (run 1)
const PROGRAM_PAUSE_MS = 616;

export class Line extends EventTarget {
  constructor(rec) {
    super();
    this.rec = rec;
    this.c = rec.config;
    this.t = 0;                  // plant clock, ms
    this.frac = 0;
    this.pos = rec.running.belt.pos_mm;
    this.phase = 'running';      // running, safe (outputs latched, runtime gone), waiting (runtime back, latch still set)
    this.phaseAt = 0;
    this.program = 'gate_position';
    this.nextProgram = null;
    this.pauseUntil = 0;
    this.slow = false;
    this.slowNow = false;
    this.motor = true;
    this.gate = false;
    this.tally = { diverted: 1, missed: 0, passed: 0 };
    this.last = null;            // the last box judged
    this.poseId = null;
    this.boxes = [];
    this.nextId = 3;
    this.placeAt = Infinity;
    this.scans = 0;
    this.resetProgram(false);
    // Start from the recorded "running" payload: box 2 on the belt, already seen by the arrival beam
    const b = rec.running.boxes.find(x => x.lane === 'belt');
    this.boxes.push(this.newBox(b.id, b.pos_mm));
    this.v.Queue[0] = this.encoder() + Math.round((this.c.sensor_to_gate_mm - b.pos_mm) / this.c.mm_per_count);
    this.v.Head = 1;
    this.v.Tracking = true;
  }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  encoder() { return Math.floor(this.pos / this.c.mm_per_count); }
  gateCounts() { return Math.round(this.c.sensor_to_gate_mm / this.c.mm_per_count); }   // GateCounts, 3000
  newBox(id, pos) { return { id, pos, lane: 'belt', result: 'pending', firedAt: null, leftAt: 0 }; }
  resetProgram(arrivalWas) {
    this.v = { Run: true, Motor: false, Arrival: false, ArrivalEdge: false, Tracking: false, AtGate: false, Gate: false, Queue: new Array(QLEN).fill(0), Head: 0, Tail: 0, slot: 0, delay: -1, hold: -1, HoldDone: false, was: arrivalWas, edgeAt: -1e9, resetAt: -1e9 };
  }
  get scanning() { return this.phase !== 'safe' && this.t >= this.pauseUntil; }
  get moving() { return this.motor; }
  beam(at) { return this.boxes.some(b => b.lane === 'belt' && b.pos >= at && b.pos - this.c.box_len_mm <= at); }

  // Visitor actions
  terminate() {
    if (this.phase !== 'running') return false;
    this.phase = 'safe'; this.phaseAt = this.t;
    this.motor = this.gate = false;          // the latch: both outputs off, at once
    this.pauseUntil = 0;
    this.resetProgram(false);
    this.emit('phase', this.phase);
    return true;
  }
  start() {
    if (this.phase !== 'waiting') return false;
    this.phase = 'running'; this.phaseAt = this.t;
    this.motor = true;
    this.emit('phase', this.phase);
    return true;
  }
  toWaiting() {
    this.phase = 'waiting'; this.phaseAt = this.t;
    this.resetProgram(this.beam(0));         // the restarted program has no memory of the box on the belt
    this.scan();
    this.emit('phase', this.phase);
  }
  // A program change waits until no box is between the beam and the gate, as the demo script does
  setProgram(id) {
    this.nextProgram = id === this.program ? null : id;
    this.emit('program');
  }
  setSlow(on) { this.slow = on; this.emit('program'); }

  // One scan of the ladder program: read inputs, run every rung, write outputs
  scan() {
    const v = this.v;
    this.scans += 1;
    v.Arrival = this.beam(0);
    v.ArrivalEdge = v.Arrival && !v.was;
    v.was = v.Arrival;
    if (v.ArrivalEdge) v.edgeAt = this.t;
    v.Motor = v.Run;
    if (this.program === 'gate_position') {
      // The seven rungs of gate_position, in order (rung 1, the motor, is above)
      if (v.ArrivalEdge) { v.slot = v.Head; v.Queue[v.Head] = this.encoder() + this.gateCounts(); }   // 2: queue its gate position
      if (v.ArrivalEdge) v.Head = (v.Head + 1) % QLEN;                                               // 3: move the back on by one
      v.Tracking = v.Head !== v.Tail;                                                                  // 4: tracked while not empty
      v.AtGate = this.encoder() >= v.Queue[v.Tail];                                                    // 5: front box's position reached
      v.Gate = v.Tracking && v.AtGate;                                                                 // 6: open the gate
    } else {
      if (v.ArrivalEdge) v.Tracking = true;
      v.delay = v.Tracking ? Math.min(TIMER_MS, v.delay < 0 ? 0 : v.delay + SCAN_MS) : -1;   // a timer starts at 0 on the scan that enables it
      v.Gate = v.Tracking && v.delay >= TIMER_MS;
    }
    v.hold = v.Gate ? Math.min(GATE_HOLD_MS, v.hold < 0 ? 0 : v.hold + SCAN_MS) : -1;
    v.HoldDone = v.hold >= GATE_HOLD_MS;
    if (v.HoldDone) {                         // gate_position rung 7 moves the front of the queue on, gate_time rung 4 resets Tracking
      if (this.program === 'gate_position') v.Tail = (v.Tail + 1) % QLEN; else v.Tracking = false;
      v.resetAt = this.t;
    }
    if (this.phase !== 'running') return;    // latched safe: the program's outputs are not applied
    this.motor = v.Motor;
    if (v.Gate && !this.gate) {
      const b = this.boxes.find(x => x.lane === 'belt' && x.result === 'pending');
      if (b) b.firedAt = b.pos;
    }
    this.gate = v.Gate;
  }

  // One 1 ms tick of the plant
  tick() {
    const c = this.c, G = c.sensor_to_gate_mm, W = c.divert_window_mm;
    this.t += 1;
    if (this.phase === 'safe' && this.t - this.phaseAt >= this.rec.restart.waiting) this.toWaiting();
    const pending = this.boxes.find(b => b.lane === 'belt' && b.result === 'pending');
    if (this.nextProgram && this.phase === 'running' && !pending && this.t >= this.pauseUntil) {
      this.program = this.nextProgram; this.nextProgram = null;
      this.pauseUntil = this.t + PROGRAM_PAUSE_MS;   // outputs keep their last values: the belt keeps moving
      this.placeAt = this.pauseUntil + 120;
      this.resetProgram(false);
      this.emit('program');
    }
    if (this.pauseUntil && this.t === this.pauseUntil) this.emit('program');
    this.slowNow = this.motor && this.slow && !!pending && pending.pos >= SLOW_AT_MM && pending.pos <= G + W;
    const step = this.motor ? (this.slowNow ? SLOW_MM_S : c.nominal_speed_mm_s) / 1000 : 0;
    this.pos += step;
    for (const b of this.boxes) if (b.lane === 'belt') b.pos += step;
    if (this.scanning && this.t % SCAN_MS === 0) this.scan();
    for (const b of this.boxes) {
      if (b.lane !== 'belt') continue;
      if (b.result === 'pending') {
        if (this.gate && b.pos >= G && b.pos <= G + W) { b.result = 'diverted'; b.lane = 'chute'; b.leftAt = this.t; this.judged(b); }
        else if (b.pos > G + W) { b.result = b.firedAt != null ? 'missed' : 'passed'; this.judged(b); }
      }
      if (b.lane === 'belt' && b.pos > c.belt_len_mm) { b.lane = 'off_end'; b.leftAt = this.t; }
    }
    if (this.motor && this.t >= this.placeAt && !this.nextProgram) {
      this.placeAt = Infinity;
      this.boxes.push(this.newBox(this.nextId++, c.box_start_mm));
    }
    if (this.boxes.length > 12) this.boxes.shift();
  }
  judged(b) {
    this.tally[b.result] += 1;
    this.last = { id: b.id, result: b.result, offset: b.firedAt == null ? null : Math.round(b.firedAt - this.c.sensor_to_gate_mm), program: this.program };
    this.placeAt = Math.max(this.placeAt === Infinity ? 0 : this.placeAt, this.t + this.rec.nextBoxAfterMs);
    this.emit('box', this.last);
  }

  step(ms) {
    this.frac += ms;
    while (this.frac >= 1) { this.tick(); this.frac -= 1; }
  }

  // Still mode (reduced motion, or motion paused): put one box at a place on the belt by running the line up to it
  poseAt(mm) {
    this.boxes = this.boxes.filter(b => b.lane !== 'belt' && b.id !== this.poseId);
    this.last = null;
    this.motor = true; this.gate = false; this.phase = 'running'; this.pauseUntil = 0; this.placeAt = Infinity;
    if (this.nextProgram) { this.program = this.nextProgram; this.nextProgram = null; }
    this.resetProgram(false);
    const b = this.newBox(this.poseId || (this.poseId = this.nextId++), this.c.box_start_mm);
    this.boxes.push(b);
    const tally = { ...this.tally };
    for (let i = 0; i < 9000 && b.lane === 'belt' && b.pos < mm; i++) this.tick();
    this.tally = tally;
    this.placeAt = Infinity;
    this.emit('program');
  }
  // Back from still mode: carry on from where the box is
  resume() {
    this.poseId = null;
    if (!this.boxes.some(b => b.lane === 'belt') && this.placeAt === Infinity) this.placeAt = this.t + this.rec.nextBoxAfterMs;
  }
}
