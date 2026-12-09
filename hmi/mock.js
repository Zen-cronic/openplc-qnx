// Simulated run for working on the HMI without the controller. Same payload as GET /api/state
// (CONTRACT.md): positions are mm past the arrival beam, and a box's pos_mm is its leading edge.
// It plays the five-beat story:
//   1. the gate-on-timer program opens the gate early after the belt slows, and box 1 misses it
//   2. the operator loads the gate-on-encoder program (STOPPED, TRANSITIONING, RUNNING), and the belt stops
//      for about 0.6 s because the PLC sets its outputs to 0 while it loads
//   3. box 2 slows down the same way and is still diverted
//   4. the runtime is killed and the supervisor holds the outputs safe
//   5. the supervisor restarts the runtime and holds the outputs (SAFE_STATE) until Start, then box 3 is diverted
// URL options: ?example=<name> holds a recorded VM payload (see startExample), ?t=<seconds> starts at that moment, ?pause=1 holds it there, ?rate=<n> plays faster or slower,
// ?hold=1 waits for the Start button after the restart instead of pressing it after a few seconds.
(function () {
  const L = window.HMI_CONFIG.layout;
  const DT = 0.05;                 // seconds per frame (20 updates a second)
  const SPEED = 200;               // nominal belt speed, mm/s
  const SLOW = 100;                // speed after the slowdown
  const SLOW_AT = L.gate_mm / 2;   // the belt slows when a box is halfway to the gate
  const COUNTS_PER_MM = 10;        // mm_per_count 0.1
  const SPAWN_MM = L.box_start_mm; // leading edge when a box is placed on the belt
  const TIME_RUNG_S = L.gate_mm / SPEED;  // the timer is set for the nominal speed
  const GATE_OPEN_S = 0.3;
  const LOOP_S = 25;
  const T0_MS = 3600000;           // controller clock (ms since boot) at the start of the run

  const S = {
    spawns: [ { id: 1, t: 0.5, slow: true }, { id: 2, t: 7.0, slow: true }, { id: 3, t: 11.95, slow: false } ],
    switchStop: 5.0, switchLoad: 5.5, switchRun: 5.6,
    killAt: 12.0, restartAt: 15.0, runningAt: 16.2, startAt: 19.2,
  };
  const at = (t, x) => Math.abs(t - x) < 1e-9;

  function build() {
    const frames = [];
    let beltPos = 0, program = 'gate_time', restarts = 0, speed = SPEED;
    let gateCmd = 'home', gateUntil = -1, firedAt = null;
    let lastEvent = 'runtime started';
    const boxes = [];
    const events = [];
    const ev = (t, text) => events.push({ t_ms: Math.round(T0_MS + t * 1000), text });
    ev(0, 'PLC running the gate on timer program');

    for (let i = 0; i * DT <= LOOP_S + 1e-9; i++) {
      const t = +(i * DT).toFixed(2);
      let plc = 'RUNNING', sup = 'OK';
      if (t >= S.switchStop && t < S.switchLoad) plc = 'STOPPED';
      if (t >= S.switchLoad && t < S.switchRun) plc = 'TRANSITIONING';
      if (t >= S.killAt && t < S.restartAt) { plc = 'FAULT'; sup = 'SAFE_STATE'; }
      if (t >= S.restartAt && t < S.runningAt) { plc = 'TRANSITIONING'; sup = 'RESTARTING'; }
      const waitStart = t >= S.runningAt && t < S.startAt;
      if (waitStart) sup = 'SAFE_STATE';
      const runtimeUp = sup === 'OK';

      if (at(t, S.switchStop)) ev(t, 'Operator loading the gate on encoder program');
      if (at(t, S.switchRun)) {
        program = 'gate_position';
        ev(t, 'PLC running the gate on encoder program');
        ev(t + 0.001, `Program changed. Scan paused ${Math.round((S.switchRun - S.switchStop) * 1000)} ms, outputs held, belt kept moving.`);
      }
      if (at(t, S.killAt)) {
        // The plant makes the outputs safe when the runtime's I/O link closes, then the supervisor reacts
        ev(t, "Runtime's link to /dev/plc closed (pid 4211). Motor off, gate closed.");
        ev(t + 0.001, 'Outputs held safe until Start.');
        ev(t + 0.05, 'Runtime stopped (signal 9). Motor off, gate closed.');
        lastEvent = 'runtime closed its I/O link: outputs safe';
        gateCmd = 'home'; gateUntil = -1;
      }
      if (at(t, S.restartAt)) ev(t, 'Supervisor restarting the runtime');
      if (at(t, S.runningAt)) { restarts += 1; lastEvent = 'runtime restarted; outputs held until Start'; ev(t, 'Runtime restarted. Outputs held safe until Start.'); }
      if (at(t, S.startAt)) { lastEvent = 'outputs released by Start'; ev(t, 'Operator pressed Start. Belt running.'); }
      for (const s of S.spawns) if (at(t, s.t)) boxes.push({ id: s.id, pos: SPAWN_MM, result: 'pending', latchT: null, fired: null, slow: s.slow, doneT: null });

      // Belt: keeps moving through a program change (outputs held), stops in safe state, waits for Start after a restart
      const running = runtimeUp;
      const slowing = boxes.some(b => b.slow && b.result === 'pending' && b.pos >= SLOW_AT);
      const target = running ? (slowing ? SLOW : SPEED) : 0;
      if (target === SLOW && speed !== SLOW) ev(t, `Belt slowed to ${SLOW} mm/s`);
      speed = target;
      if (i > 0) beltPos += speed * DT;

      const scanning = plc === 'RUNNING';
      for (const b of boxes) {
        if (b.result === 'diverted') continue;
        if (i > 0) b.pos += speed * DT;
        if (!running) continue;
        if (b.result === 'pending' && b.latchT == null && b.pos >= 0 && b.pos < L.box_mm) { b.latchT = t; ev(t, `Box ${b.id} reached the arrival beam`); }
        if (scanning && b.result === 'pending' && b.latchT != null && b.fired == null) {
          const fire = program === 'gate_time' ? t - b.latchT >= TIME_RUNG_S - 1e-9 : b.pos >= L.gate_mm + 1;
          if (fire) { b.fired = +b.pos.toFixed(1); b.program = program; firedAt = b.fired; gateCmd = 'divert'; gateUntil = t + GATE_OPEN_S; ev(t, `Gate opened with box ${b.id} at ${Math.round(b.fired)} mm`); }
        }
        if (b.result === 'pending' && gateCmd === 'divert' && b.pos >= L.gate_mm && b.pos <= L.gate_mm + L.window_mm) {
          b.result = 'diverted'; b.doneT = t; { const o = Math.round(firedAt - L.gate_mm); ev(t, `Box ${b.id} diverted. Gate on target (${o < 0 ? "-" : "+"}${Math.abs(o)} mm).`); }
        } else if (b.result === 'pending' && b.pos > L.gate_mm + L.window_mm) {
          b.doneT = t;
          if (b.fired != null) { b.result = 'missed'; ev(t, `Box ${b.id} missed. Gate opened ${Math.round(L.gate_mm - b.fired)} mm early.`); }
          else { b.result = 'passed'; ev(t, `Box ${b.id} passed the gate`); }
        }
      }
      if (gateCmd === 'divert' && t >= gateUntil) gateCmd = 'home';
      for (let k = boxes.length - 1; k >= 0; k--) {
        const b = boxes[k];
        if (b.pos > L.belt_mm + 60 || (b.result !== 'pending' && t - b.doneT > 14)) boxes.splice(k, 1);
      }

      const covers = x => boxes.some(b => b.result !== 'diverted' && b.pos >= x && b.pos - L.box_mm <= x);
      const jitter = (i * 7919) % 23;
      frames.push({
        t_ms: Math.round(T0_MS + t * 1000),
        plc: { state: plc, program, scan_period_us: scanning ? 10000 : 0, last_scan_us: scanning ? 36 + jitter : 0, overruns: 0 },
        belt: { running: speed > 0, pos_mm: +beltPos.toFixed(1), speed_mm_s: speed, encoder_counts: Math.round(beltPos * COUNTS_PER_MM) },
        sensors: { arrival: covers(0), gate: covers(L.gate_mm) },
        gate: { cmd: runtimeUp ? gateCmd : 'home', fired_at_mm: firedAt },
        // The plant reports a box's gate opening once the box reaches the gate beam
        boxes: boxes.map(b => {
          const seen = b.fired != null && b.pos >= L.gate_mm;
          const lane = b.result === 'diverted' ? 'chute' : b.pos > L.belt_mm ? 'off_end' : 'belt';
          return { id: b.id, pos_mm: +b.pos.toFixed(1), result: b.result, fired_at_mm: seen ? b.fired : null, program: seen ? b.program : null, lane };
        }),
        supervisor: { state: sup, restarts, last_event: lastEvent },
        events: events.slice(-12),
      });
    }
    return frames;
  }

  // ?example=running|terminated|waiting: hold one payload recorded on the QEMU VM (examples/plant3d-<name>.json,
  // the same three as CONTRACT.md "3D plant view"), sent again 20 times a second like a live line at rest.
  // ?example=all steps through the three, 4 s each.
  function startExample(onState, name) {
    const names = name === 'all' ? ['running', 'terminated', 'waiting'] : [name];
    Promise.all(names.map(n => fetch(`examples/plant3d-${n}.json`, { cache: 'no-store' }).then(r => r.json()))).then(docs => {
      let k = 0, n = 0;
      const send = () => onState(docs[k], false);
      send();
      setInterval(() => { n += 1; if (docs.length > 1 && n % 80 === 0) k = (k + 1) % docs.length; send(); }, DT * 1000);
    });
    return { pressStart() {} };
  }

  window.HmiMock = {
    start(onState) {
      const q = new URLSearchParams(location.search.slice(1) + "&" + location.hash.slice(1));
      if (q.get('example')) return startExample(onState, q.get('example'));
      const frames = build();
      const rate = Math.max(0.1, parseFloat(q.get('rate') || '1'));
      let i = Math.min(frames.length - 1, Math.max(0, Math.round(parseFloat(q.get('t') || '0') / DT)));
      const paused = q.get('pause') === '1';
      const hold = q.get('hold') === '1';
      const waitFrom = Math.round(S.runningAt / DT), startFrame = Math.round(S.startAt / DT);
      // Replay every frame up to the start point so the HMI's own history (tally, box table) matches
      for (let k = 0; k <= i; k++) onState(frames[k], k < i);
      const ctl = {
        // Start pressed while the belt waits: jump to the moment the belt starts
        pressStart() {
          if (i >= waitFrom && i < startFrame) { for (let k = i + 1; k <= startFrame; k++) onState(frames[k], k < startFrame); i = startFrame; }
        },
      };
      if (paused) return ctl;
      setInterval(() => {
        if (hold && i === startFrame - 1) return;
        i += 1;
        if (i >= frames.length) { i = 0; onState(null, false); }
        onState(frames[i], false);
      }, (DT * 1000) / rate);
      return ctl;
    },
  };
})();
