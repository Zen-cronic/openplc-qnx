// Conveyor HMI. Reads GET /api/state once, then follows GET /api/events (SSE, one "state" event per change).
// The Start button sends POST /api/start.
// Served from localhost it replays mock.js unless ?live=1 is set. ?mock=1 forces the replay anywhere.
// Other URL options: ?theme=cabinet|dark|print, ?scan=number|ontime, ?layout=full|compact|stacked,
// and for the replay only ?plant=sim|bench|pi (live, the plant comes from GET /api/config).
// ?lang=fr shows the page in Canadian French. Every text stays English in this file and goes through tr() (i18n.js) only
// where it is written to the page, after every comparison.
(function () {
  const CFG = window.HMI_CONFIG;
  const { tr, num, on: french } = window.HMI_I18N;
  window.HMI_I18N.page();
  // Options come from the query string or the hash (#scan=ontime works where a server refuses query strings)
  const q = new URLSearchParams(location.search.slice(1) + "&" + location.hash.slice(1));
  const local = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname);
  const useMock = q.get('mock') === '1' || (local && q.get('live') !== '1');
  if (q.get('theme')) document.documentElement.dataset.theme = q.get('theme');
  // B2 Night floor is the default (data-palette in index.html). ?palette=current shows the cabinet theme, a|b|c|a2|a3 the other options.
  if (q.get('palette') === 'current') delete document.documentElement.dataset.palette;
  else if (/^(a|b|c|a2|a3|b2)$/.test(q.get('palette') || '')) document.documentElement.dataset.palette = q.get('palette');
  const scanMode = q.get('scan') || CFG.scanDisplay;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SVGNS = 'http://www.w3.org/2000/svg';

  const $ = id => document.getElementById(id);
  const screen = $('screen');
  screen.dataset.scan = scanMode;

  // Layout: "compact" is the half-width layout at 960x540, "stacked" is a narrow portrait screen
  function pickLayout() {
    const forced = q.get('layout');
    const w = innerWidth, h = innerHeight;
    screen.dataset.layout = forced || (w < 1280 && w / h >= 1.3 ? 'compact' : w < 1100 ? 'stacked' : 'full');
  }
  pickLayout();
  addEventListener('resize', pickLayout);

  // What the screen shows: a simulated line, the bench rig (simulated belt, real output pins) or a real belt (no label)
  const PLANT_LABEL = { sim: 'Simulated line', bench: 'Simulated belt, real outputs' };
  function setPlant(p) {
    screen.dataset.plant = p;
    const label = PLANT_LABEL[p] || '';
    for (const n of document.querySelectorAll('.plant-label')) { n.textContent = tr(label); n.hidden = !label; }
  }

  // HMI-side memory
  let layout = { ...CFG.layout };
  let prev = null;
  let lastUpdateAt = 0;
  let lastFrame = null;
  let history, order, trend, seenEvents, eventList, chute, lastSwitch, switchStart, restartAt, lastResult, lateUntil, beltStops;
  function reset() {
    prev = null; history = new Map(); order = 0; trend = []; seenEvents = new Set(); eventList = [];
    chute = []; lastSwitch = null; switchStart = null; restartAt = null; lastResult = null; lateUntil = 0; beltStops = [];
  }
  reset();

  // Formatting
  const two = n => (n < 10 ? '0' : '') + n;
  function clock(tms, withTenths) {
    if (tms == null) return '--';
    if (tms > 1e12) {
      const d = new Date(tms);
      return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}` + (withTenths ? '.' + Math.floor(d.getMilliseconds() / 100) : '');
    }
    const s = tms / 1000;
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
    const base = (h ? `${h}:${two(m)}` : `${m}`) + `:${two(sec)}`;
    return withTenths ? `${base}.${Math.floor((tms % 1000) / 100)}` : base;
  }
  const tzName = tms => (new Intl.DateTimeFormat(french ? 'fr-CA' : 'en-US', { timeZoneName: 'short' }).formatToParts(new Date(tms)).find(p => p.type === 'timeZoneName') || {}).value || 'local';
  const mm = v => `${Math.round(v)} mm`;
  // The divert window runs from the gate to window_mm past it. A box is on target when the gate opened inside it.
  const onTarget = err => err >= -0.5 && err <= layout.window_mm + 0.5;
  const windowText = () => `${Math.round(layout.gate_mm)} to ${Math.round(layout.gate_mm + layout.window_mm)} mm`;
  // Measured offset from the gate, signed: +2 mm is 2 mm past the gate
  function offset(err) {
    const a = Math.round(Math.abs(err));
    return a === 0 ? '0 mm' : `${err < 0 ? '-' : '+'}${a} mm`;
  }
  function offBy(err) {
    const a = Math.round(Math.abs(err));
    if (a === 0) return 'at the gate';
    return `${a} mm ${err < 0 ? 'early' : 'late'}`;
  }
  const progName = p => CFG.programs[p] || p || '--';
  const resultWord = r => ({ diverted: 'Diverted', missed: 'Missed', passed: 'Passed', pending: 'On belt' }[r] || r);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  // Controller text can carry program ids. Show their names instead.
  function plain(t) {
    // Controller text may join two clauses with a semicolon or a colon. Show them as two sentences.
    let out = String(t).replace(/[;:]\s*(\w)/g, (m, c) => '. ' + c.toUpperCase());
    // No process ids or device paths on screen
    out = out.replace(/\s*\(pid \d+\)/g, '').replace(/Runtime's link to \/dev\/plc closed/g, 'Controller software stopped').replace(/link to \/dev\/plc closed/g, 'Controller software stopped');
    out = out.replace(/Runtime stopped \(signal 9\)/g, 'Runtime terminated').replace(/\s*\(signal \d+\)/g, '');
    // Recordings made before the rename say "gate home". The screen calls that position "closed" everywhere.
    out = out.replace(/\bgate home\b/g, 'gate closed');
    // A restart brings the runtime back, not the belt: the belt stays stopped until an operator presses Start.
    // Never "restarted" on its own, which reads as the machine starting by itself.
    out = out.replace(/^Runtime restarted \(restart \d+\)\.?$/i, 'Runtime starting again. Belt stays stopped.');
    out = out.replace(/^Runtime restarted\. Outputs held (safe )?until Start\.?$/i, 'Runtime back. Belt stays stopped until an operator presses Start.');
    // "Held" is controller wording. On screen, say what the outputs and the belt do.
    out = out.replace(/^Outputs held safe until Start\.?$/i, 'Outputs stay safe until an operator presses Start.');
    out = out.replace(/\boutputs held, belt kept moving\b/i, 'outputs kept their last values, belt kept moving');
    // State names the controller may print, in plain words
    out = out.replace(/\bPLC (RUNNING|STOPPED|TRANSITIONING|FAULT)\b/g, (m, w) => 'PLC ' + { RUNNING: 'running', STOPPED: 'stopped', TRANSITIONING: 'loading a program', FAULT: 'not responding' }[w]);
    for (const id in CFG.programs) out = out.split(id).join(CFG.programs[id].toLowerCase());
    return out;
  }

  // Conveyor drawing, built once
  const svg = $('line');
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const text = (x, y, str, cls, parent, anchor) => {
    const n = el('text', { x, y, class: cls || 't-label', 'text-anchor': anchor || 'middle' }, parent);
    n.textContent = tr(str);
    if (anchor) n.style.textAnchor = anchor;
    return n;
  };
  const Y = { railTop: 62, railBot: 144, beltTop: 64, beltBot: 142, mid: 103, chute: 96, ruler: 262 };
  const parts = {};
  // Positions are mm past the arrival beam (CONTRACT.md). The belt is drawn 800 units wide whatever its length.
  let K = 1, X0 = 0;
  const X = v => (v + X0) * K;
  // The plant drops a box once its leading edge passes belt_mm past the arrival beam
  const beltEnd = () => layout.belt_mm;

  function buildLine() {
    svg.textContent = '';
    const L = layout;
    K = 800 / (L.belt_mm + L.infeed_mm); X0 = L.infeed_mm;
    const xEnd = X(beltEnd()), xGate = X(L.gate_mm), xBeam = X(0), win = L.window_mm * K;
    svg.setAttribute('viewBox', `-24 0 ${xEnd + 132} 340`);
    setText('gate-mm-label', String(Math.round(L.gate_mm)));
    const defs = el('defs', {}, svg);
    const pat = el('pattern', { id: 'cleats', width: 40, height: 10, patternUnits: 'userSpaceOnUse' }, defs);
    el('rect', { x: 0, y: 0, width: 40, height: 10, class: 'belt' }, pat);
    el('line', { x1: 0, y1: 0, x2: 0, y2: 10, class: 'cleat' }, pat);
    parts.cleats = pat;
    const hatch = el('pattern', { id: 'hatch', width: 16, height: 16, patternUnits: 'userSpaceOnUse' }, defs);
    el('path', { d: 'M-4,4 l8,-8 M0,16 l16,-16 M12,20 l8,-8', class: 'hatch-line' }, hatch);

    // Labels above
    text(xBeam, 30, 'Arrival beam', 't-strong', svg);
    text(xGate - 30, 30, 'Gate', 't-strong', svg);

    // Chute and end bin
    const chuteX = xGate - 40;
    el('path', { d: `M${chuteX},${Y.railBot} v${Y.chute} h150 v-${Y.chute}`, class: 'chute' }, svg);
    text(chuteX + 162, Y.railBot + 34, 'Diverted', 't-label', svg, 'start');
    parts.chuteCount = text(chuteX + 162, Y.railBot + 58, '', 't-num', svg, 'start');
    el('rect', { x: xEnd + 12, y: Y.beltTop, width: 72, height: Y.beltBot - Y.beltTop, class: 'bin' }, svg);
    text(xEnd + 48, Y.railBot + 28, 'Belt end', 't-label', svg);

    // Belt
    el('rect', { x: 0, y: Y.beltTop, width: xEnd, height: Y.beltBot - Y.beltTop, fill: 'url(#cleats)' }, svg);
    el('rect', { x: -12, y: Y.railTop - 2, width: 12, height: Y.railBot - Y.railTop + 4, class: 'pulley' }, svg);
    el('rect', { x: xEnd, y: Y.railTop - 2, width: 12, height: Y.railBot - Y.railTop + 4, class: 'pulley' }, svg);
    el('line', { x1: -12, y1: Y.railTop, x2: xEnd + 12, y2: Y.railTop, class: 'rail' }, svg);
    el('line', { x1: -12, y1: Y.railBot, x2: chuteX, y2: Y.railBot, class: 'rail' }, svg);
    el('line', { x1: chuteX + 150, y1: Y.railBot, x2: xEnd + 12, y2: Y.railBot, class: 'rail' }, svg);
    parts.runLabel = text(xBeam + 30, Y.railBot + 28, 'Belt runs left to right', 't-label', svg, 'start');
    parts.safe = el('rect', { x: 0, y: Y.beltTop, width: xEnd, height: Y.beltBot - Y.beltTop, class: 'safe-cover', visibility: 'hidden' }, svg);

    // Divert window on the belt: the box's leading edge must be here while the gate is open
    el('rect', { x: xGate, y: Y.beltTop, width: win, height: Y.beltBot - Y.beltTop, class: 'window' }, svg);
    el('line', { x1: xGate, y1: Y.beltTop, x2: xGate, y2: Y.beltBot, class: 'gate-ref' }, svg);

    // Arrival beam
    parts.beam = el('line', { x1: xBeam, y1: Y.railTop - 14, x2: xBeam, y2: Y.railBot + 14, class: 'beam' }, svg);
    el('rect', { x: xBeam - 8, y: Y.railTop - 22, width: 16, height: 12, class: 'sensor' }, svg);
    parts.receiver = el('rect', { x: xBeam - 8, y: Y.railBot + 10, width: 16, height: 12, class: 'sensor' }, svg);

    // Where the gate opened, under the boxes
    parts.fire = el('g', { visibility: 'hidden' }, svg);
    parts.fireLine = el('line', { y1: Y.beltTop - 6, y2: Y.ruler, class: 'fire' }, parts.fire);
    parts.gapLine = el('line', { y1: Y.ruler - 16, y2: Y.ruler - 16, class: 'gap-line' }, parts.fire);

    // Boxes
    parts.boxes = el('g', {}, svg);

    // Gate paddle, pivoted upstream on the far rail. It swings across the belt to push the box into the chute.
    const px = xGate - 82, py = Y.railTop - 4;
    parts.paddle = el('g', { class: 'paddle-g', style: `transform-origin: ${px}px ${py}px` }, svg);
    el('line', { x1: px, y1: py, x2: px + 108, y2: py, class: 'paddle' }, parts.paddle);
    el('circle', { cx: px, cy: py, r: 7, class: 'pivot' }, svg);

    // Safe-state plate, under the belt between the arrival beam and the chute, so a box stopped anywhere on the belt
    // stays in view. It takes the place of the direction label, and uses the banner's words.
    parts.safePlate = el('g', { visibility: 'hidden' }, svg);
    const plateW = Math.min(french ? 440 : 400, chuteX - 12), plateX = chuteX - 12 - plateW, plateY = Y.railBot + 28;
    el('rect', { x: plateX, y: plateY, width: plateW, height: 48, class: 'safe-plate', rx: 2 }, parts.safePlate);
    text(plateX + plateW / 2, plateY + 34, 'MOTOR OFF, GATE CLOSED', 'safe-word', parts.safePlate);

    // Ruler: mm past the arrival beam
    const r = el('g', {}, svg);
    el('line', { x1: 0, y1: Y.ruler, x2: xEnd, y2: Y.ruler, class: 'ruler' }, r);
    for (let v = Math.ceil(-L.infeed_mm / 50) * 50; v <= beltEnd(); v += 50) {
      const big = v % 100 === 0;
      el('line', { x1: X(v), y1: Y.ruler, x2: X(v), y2: Y.ruler + (big ? 12 : 6), class: 'ruler' }, r);
      if (big && v >= 0) text(X(v), Y.ruler + 30, String(v), 't-num', r);
    }
    text(xEnd + 40, Y.ruler + 30, 'mm', 't-num', r, 'start');
    el('line', { x1: xGate, y1: Y.railBot + Y.chute + 2, x2: xGate, y2: Y.ruler, class: 'gate-ref solid' }, svg);

    // Tag under the ruler: where the gate opened
    parts.fireTag = el('g', { class: 'fire-tag', visibility: 'hidden' }, svg);
    parts.fireTagRect = el('rect', { y: Y.ruler + 38, height: 36, rx: 2 }, parts.fireTag);
    parts.fireTagText = text(0, Y.ruler + 62, '', '', parts.fireTag);
  }

  // A box is drawn from its leading edge (pos_mm) back one box length
  function drawBoxes(f) {
    const g = parts.boxes;
    g.textContent = '';
    const L = layout, w = L.box_mm * K;
    const draw = (id, x, cy, result) => {
      const b = el('g', { class: `box ${result}` }, g);
      el('rect', { x, y: cy - 28, width: w, height: 56, rx: 2 }, b);
      const t = el('text', { x: x + w / 2, y: cy + 1 }, b);
      t.textContent = String(id);
    };
    chute.slice(-2).forEach((id, i) => draw(id, X(L.gate_mm) - 26 + i * 70, Y.railBot + 50, 'diverted'));
    parts.chuteCount.textContent = chute.length ? tr(`${chute.length} total`) : '';
    for (const b of f.boxes || []) {
      if (b.result === 'diverted') continue;
      // Past the belt end the plant has dropped the box: show it in the end bin
      const lead = b.pos_mm >= beltEnd() ? X(beltEnd()) + 12 + w : X(b.pos_mm);
      if (lead - w < -12) continue;
      draw(b.id, lead - w, Y.mid, b.result);
    }
  }

  // `where` tells tr() which meaning a word has here
  function setText(id, text, where) { const n = $(id), v = tr(text, where); if (n && n.textContent !== v) n.textContent = v; }
  function setFlag(id, on, onWord, offWord) { const n = $(id); n.textContent = tr(on ? onWord : offWord); n.dataset.flag = on ? 'on' : 'off'; }

  // Merge one state payload into HMI memory
  function ingest(f) {
    const p = prev;
    for (const e of f.events || []) {
      const key = `${e.t_ms}|${e.text}`;
      if (!seenEvents.has(key)) { seenEvents.add(key); eventList.push(e); }
    }
    if (eventList.length > 200) eventList = eventList.slice(-200);

    for (const b of f.boxes || []) {
      let h = history.get(b.id);
      if (!h) {
        h = { id: b.id, program: null, fired: null, result: b.result, order: order++ }; history.set(b.id, h);
        if (b.result === 'diverted') chute.push(b.id);  // already in the chute when the page connected
      }
      // Each box carries its own gate opening and the program that opened it (CONTRACT.md)
      if (b.fired_at_mm != null) h.fired = b.fired_at_mm;
      if (b.program) h.program = b.program;
      if (h.result !== b.result) {
        h.result = b.result;
        if (b.result === 'diverted' && !chute.includes(b.id)) chute.push(b.id);
        if (b.result === 'diverted' || b.result === 'missed') lastResult = { id: b.id, result: b.result, t_ms: f.t_ms };
      }
    }
    // Program switch
    const changing = s => s === 'STOPPED' || s === 'TRANSITIONING';
    if (p && p.plc.state === 'RUNNING' && changing(f.plc.state) && f.supervisor.state === 'OK') switchStart = { beltKept: f.belt.running };
    if (switchStart && changing(f.plc.state) && !f.belt.running) switchStart.beltKept = false;
    if (f.supervisor.state !== 'OK') switchStart = null;
    // A switch is a program change while the supervisor is OK, not the reload after a restart
    if (p && p.plc.program && p.plc.program !== f.plc.program && f.plc.state === 'RUNNING' && p.supervisor.state === 'OK' && f.supervisor.state === 'OK') {
      lastSwitch = { to: f.plc.program, t_ms: f.t_ms, beltKept: switchStart ? switchStart.beltKept : f.belt.running };
      switchStart = null;
    }
    if (p && p.belt.running && !f.belt.running) beltStops.push({ from: f.t_ms, to: null });
    if (p && !p.belt.running && f.belt.running && beltStops.length) beltStops[beltStops.length - 1].to = f.t_ms;
    if (beltStops.length > 20) beltStops.shift();
    if (p && f.supervisor.restarts > p.supervisor.restarts) restartAt = f.t_ms;
    if (p && f.plc.overruns > p.plc.overruns) lateUntil = f.t_ms + 10000;
    if (f.plc.state === 'RUNNING' && f.plc.last_scan_us > 0) trend.push({ t: f.t_ms, us: f.plc.last_scan_us });
    while (trend.length && trend[0].t < f.t_ms - 30000) trend.shift();
    prev = f;
  }

  // After a restart the supervisor holds the outputs (SAFE_STATE) until an operator presses Start (CONTRACT.md)
  const heldForStart = f => f.supervisor.state === 'SAFE_STATE' && f.plc.state === 'RUNNING' && /until start/i.test(f.supervisor.last_event || '');
  const waitingForStart = f => heldForStart(f) && !f.belt.running;

  // One word for the current moment, kept on #screen[data-state] for tests and screenshots
  function beat(f, stale) {
    if (stale) return 'stale';
    if (!f) return 'connecting';
    if (waitingForStart(f)) return 'waiting-start';
    if (f.supervisor.state === 'SAFE_STATE' || f.plc.state === 'FAULT') return 'safe-state';
    if (f.supervisor.state === 'RESTARTING') return 'restarting';
    if (f.plc.state === 'TRANSITIONING') return 'switching';
    if (f.plc.state === 'STOPPED') return 'stopped';
    if (restartAt != null && f.t_ms - restartAt < 10000) return 'restarted';
    if (lastResult && f.t_ms - lastResult.t_ms < 8000) return lastResult.result;
    return f.plc.state === 'RUNNING' ? 'running' : 'stopped';
  }

  const recentEvent = (f, re, ms) => eventList.some(e => f.t_ms - e.t_ms < ms && re.test(e.text));

  // A program change pauses the scan for well under a second, too short to read. After it ends the banner keeps a
  // short note for SWITCH_HOLD_MS, in the past tense because the change is over. A newer box result or any
  // other state ends it sooner.
  const SWITCH_HOLD_MS = 3000;
  function justSwitched(f) {
    if (!lastSwitch || f.t_ms < lastSwitch.t_ms || f.t_ms - lastSwitch.t_ms >= SWITCH_HOLD_MS) return false;
    if (lastResult && lastResult.t_ms > lastSwitch.t_ms) return false;
    return f.plc.state === 'RUNNING' && f.supervisor.state === 'OK';
  }

  function alarmFor(f, stale, b) {
    if (stale) return { level: 'stale', tag: 'No data', text: `No update from the controller since ${clock(f ? f.t_ms : null)}. Values shown are out of date.`, short: 'No update from the controller' };
    if (!f) return { level: 'none', tag: 'Status', text: 'Connecting to the controller', short: 'Connecting' };
    if (b === 'waiting-start') return { level: 'info', tag: 'Press Start', text: 'The runtime is back. The belt stays stopped until an operator presses Start.', short: 'Runtime back. Belt waits for Start.' };
    if (f.supervisor.state === 'SAFE_STATE') {
      // The plant makes the outputs safe the moment the runtime's I/O link closes, before the supervisor reacts
      const closed = /link/i.test(f.supervisor.last_event || '') || recentEvent(f, /link to \/dev\/plc closed|link closed/i, 15000);
      return closed
        ? { level: 'alarm', tag: 'Outputs safe', text: 'The PLC runtime stopped. The plant turned the motor off and closed the gate at once.', short: 'Controller software stopped. Motor off, gate closed.' }
        : { level: 'alarm', tag: 'Outputs safe', text: 'The PLC runtime stopped. The supervisor turned the motor off and closed the gate.', short: 'Runtime stopped. Motor off, gate closed.' };
    }
    if (f.plc.state === 'FAULT') return { level: 'alarm', tag: 'PLC fault', text: 'The PLC runtime stopped responding.', short: 'Runtime not responding' };
    if (f.supervisor.state === 'RESTARTING') return { level: 'warn', tag: 'Restarting', text: 'The supervisor is starting the runtime again. Outputs stay safe until it runs.', short: 'Restarting the runtime' };
    if (f.plc.state === 'TRANSITIONING') return f.belt.running
      ? { level: 'info', tag: 'Switching program', text: 'Loading the new program. The outputs keep their last values, so the belt keeps moving.', short: 'Loading program. Belt keeps moving.' }
      : { level: 'info', tag: 'Switching program', text: 'Loading the new program. The belt is stopped until it runs.', short: 'Loading program. Belt stopped.' };
    if (f.plc.state === 'STOPPED') return f.belt.running
      ? { level: 'info', tag: 'PLC paused', text: 'The PLC paused its program. The outputs keep their last values, so the belt keeps moving.', short: 'PLC paused. Belt keeps moving.' }
      : { level: 'info', tag: 'PLC stopped', text: 'The PLC stopped its program. The belt is stopped.', short: 'PLC stopped. Belt stopped.' };
    if (justSwitched(f)) {
      const name = progName(lastSwitch.to).toLowerCase();
      return lastSwitch.beltKept && f.belt.running
        ? { level: 'info', tag: 'Program changed', text: `Now running ${name}. The outputs kept their last values during the change, so the belt kept moving.`, short: 'Program changed. Belt kept moving.' }
        : { level: 'info', tag: 'Program changed', text: `Now running ${name}. The belt stopped during the change.`, short: 'Program changed. Belt stopped.' };
    }
    // A miss under the old program is not news once the program has changed
    if (b === 'missed' && !(lastSwitch && lastSwitch.t_ms > lastResult.t_ms)) {
      const h = history.get(lastResult.id);
      return { level: 'warn', tag: 'Box missed', text: `Box ${h.id} missed the gate. The gate opened ${offBy(h.fired - layout.gate_mm)}.`, short: `Box ${h.id} missed. Gate opened ${offBy(h.fired - layout.gate_mm)}.` };
    }
    return { level: 'none', tag: 'Normal', text: 'No active alarms', short: 'No active alarms' };
  }

  const PLC_WORD = { RUNNING: 'Running', STOPPED: 'Stopped', TRANSITIONING: 'Switching', FAULT: 'Stopped' };
  const PLC_WHY = {
    RUNNING: 'Running the ladder program',
    STOPPED: 'Not running the program',
    TRANSITIONING: 'Loading the new program between scans',
    FAULT: 'The runtime stopped responding',
  };
  const SUP_WORD = { OK: 'Watching', SAFE_STATE: 'Outputs safe', RESTARTING: 'Restarting' };

  function render(f, stale) {
    const b = beat(f, stale);
    screen.dataset.state = b;
    const a = alarmFor(f, stale, b);
    $('alarm').dataset.level = a.level;
    setText('alarm-tag', a.tag, 'state');
    setText('alarm-text', a.text);
    const startFailed = !!$('start-msg').textContent && !!f && waitingForStart(f);
    if (!startFailed) setText('start-msg', '');
    setText('alarm-short', startFailed ? 'Start not taken. Press Start again.' : a.short, 'short');
    screen.dataset.link = stale ? 'stale' : (f ? 'live' : 'connecting');
    const start = $('start');
    start.disabled = !f || stale || !waitingForStart(f);
    if (!f) return;
    screen.dataset.supervisor = f.supervisor.state;
    screen.dataset.plc = f.plc.state;
    screen.dataset.program = f.plc.program || '';
    // Test and film hooks, nothing visible: the gate's state, and on the bench rig the
    // boxes started by the real arrival beam (one per hand pass) and the logged gate-beam breaks
    screen.dataset.gate = f.gate.cmd === 'divert' ? 'open' : 'closed';
    if (f.real_beams) {
      screen.dataset.boxesSpawned = String(f.real_beams.arrival_breaks);
      screen.dataset.gateBreaks = String(f.real_beams.gate_breaks);
    }

    setText('clock', clock(f.t_ms));
    // The controller counts from its own boot (CLOCK_MONOTONIC), so its times are uptime, not a time of day.
    // A wall-clock time would show as the time here, with this computer's time zone.
    setText('clock-label', f.t_ms > 1e12 ? `Time (${tzName(f.t_ms)})` : 'Controller uptime');
    setText('link-text', stale ? 'No update' : (useMock ? 'Simulated' : 'Live'));

    // Conveyor I/O
    const waiting = waitingForStart(f);
    setFlag('belt-state', f.belt.running, 'Running', waiting ? 'Waiting for Start' : 'Stopped');
    setText('belt-speed', String(Math.round(f.belt.speed_mm_s)));
    setText('belt-counts', String(f.belt.encoder_counts));
    setFlag('sensor-arrival', f.sensors.arrival, 'Box present', 'Clear');
    setFlag('sensor-gate', f.sensors.gate, 'Box present', 'Clear');
    const divert = f.gate.cmd === 'divert';
    setFlag('gate-cmd', divert, 'Open', 'Closed');
    setText('compact-belt', f.belt.running ? `Running, ${Math.round(f.belt.speed_mm_s)} mm/s` : (waiting ? 'Waiting for Start' : 'Stopped'));

    // Conveyor drawing
    if (!reduceMotion) parts.cleats.setAttribute('patternTransform', `translate(${(f.belt.pos_mm % 40).toFixed(1)} 0)`);
    parts.beam.classList.toggle('on', !!f.sensors.arrival);
    parts.receiver.classList.toggle('on', !!f.sensors.arrival);
    parts.paddle.style.transform = divert ? 'rotate(40deg)' : 'rotate(0deg)';
    const safe = f.supervisor.state === 'SAFE_STATE' && !waiting;
    parts.safe.setAttribute('visibility', safe ? 'visible' : 'hidden');
    parts.safePlate.setAttribute('visibility', safe ? 'visible' : 'hidden');
    parts.runLabel.setAttribute('visibility', safe ? 'hidden' : 'visible');
    drawBoxes(f);

    // Latest box with a gate opening drives the marker and the verdict
    const latest = [...history.values()].filter(h => h.fired != null).sort((x, y) => y.order - x.order)[0];
    const v = $('verdict');
    if (latest) {
      const err = latest.fired - layout.gate_mm;
      const ok = onTarget(err);
      parts.fire.setAttribute('visibility', 'visible');
      parts.fireTag.setAttribute('visibility', 'visible');
      const xf = X(latest.fired);
      parts.fireLine.setAttribute('x1', xf); parts.fireLine.setAttribute('x2', xf);
      parts.fireLine.classList.toggle('off', !ok);
      parts.gapLine.setAttribute('x1', xf); parts.gapLine.setAttribute('x2', X(layout.gate_mm));
      parts.gapLine.setAttribute('visibility', ok ? 'hidden' : 'visible');
      const label = tr(ok ? `Gate opened at ${Math.round(latest.fired)} mm, ${offset(err)} from the gate` : `Gate opened at ${Math.round(latest.fired)} mm, ${offBy(err)}`);
      parts.fireTagText.textContent = label;
      let w = label.length * 9.4 + 36;
      try { w = parts.fireTagText.getComputedTextLength() + 36 || w; } catch (e) { /* keep the estimate */ }
      const tx = Math.max(0, Math.min(X(beltEnd()) - w, xf - w / 2));
      parts.fireTagRect.setAttribute('x', tx); parts.fireTagRect.setAttribute('width', w);
      parts.fireTagText.setAttribute('x', tx + w / 2);
      parts.fireTag.setAttribute('class', `fire-tag${ok ? '' : ' off'}`);

      v.dataset.result = latest.result === 'pending' ? 'none' : latest.result;
      setText('verdict-box', `Box ${latest.id}, ${progName(latest.program).toLowerCase()}`);
      const word = tr(latest.result === 'pending' ? 'Gate opened' : resultWord(latest.result));
      const dist = tr(offset(err));
      const html = `<span class="chip big ${latest.result}">${word}</span> <span class="dist">${dist}</span>`;
      const big = $('verdict-big');
      if (big.dataset.html !== html) { big.innerHTML = html; big.dataset.html = html; }
      let why;
      if (latest.result === 'missed') why = `The gate opened at ${mm(latest.fired)}, before the box reached it at ${mm(layout.gate_mm)}. The gate had closed again when the box arrived, so the box went past.`;
      else if (latest.result === 'diverted') why = `The gate opened at ${mm(latest.fired)}, ${offset(err)} from the gate and inside the divert window of ${windowText()}. The box went into the chute.`;
      else why = `The gate opened at ${mm(latest.fired)}, ${offset(err)} from the gate. Box ${latest.id} is still on its way to the gate.`;
      setText('verdict-why', why);
    } else {
      parts.fire.setAttribute('visibility', 'hidden');
      parts.fireTag.setAttribute('visibility', 'hidden');
      v.dataset.result = 'none';
    }
    drawStrip();
    drawRecent();

    // Box table, newest first
    const tbody = $('box-rows');
    const rows = [...history.values()].filter(h => h.fired != null || h.result !== 'pending').sort((x, y) => y.order - x.order).slice(0, 3);
    const html = rows.length ? rows.map(h => {
      const err = h.fired != null ? h.fired - layout.gate_mm : null;
      return `<tr data-result="${h.result}"><td class="num">${h.id}</td><td>${tr(progName(h.program))}</td>` +
        `<td class="r num">${h.fired != null ? tr(mm(h.fired)) : '--'}</td><td class="r num">${err != null ? tr(offset(err)) : '--'}</td>` +
        `<td><span class="chip ${h.result}">${tr(resultWord(h.result))}</span></td></tr>`;
    }).join('') : `<tr class="empty"><td colspan="5">${tr('No boxes yet')}</td></tr>`;
    if (tbody.dataset.html !== html) { tbody.innerHTML = html; tbody.dataset.html = html; }

    // PLC
    const ps = $('plc-state');
    // TRANSITIONING means loading a program, or starting again under the supervisor
    const booting = f.plc.state === 'TRANSITIONING' && f.supervisor.state !== 'OK';
    const swapping = f.plc.state === 'TRANSITIONING' && !booting;
    ps.dataset.state = booting ? 'STARTING' : f.plc.state;
    setText('plc-state', booting ? 'Starting' : (PLC_WORD[f.plc.state] || f.plc.state));
    setText('plc-why', booting ? 'The supervisor is starting the runtime' : (PLC_WHY[f.plc.state] || ''));
    for (const li of $('programs').children) {
      li.classList.toggle('active', li.dataset.program === f.plc.program && !swapping);
      li.classList.toggle('loading', swapping && li.dataset.program !== f.plc.program);
    }
    const loading = swapping ? [...$('programs').children].find(li => li.dataset.program !== f.plc.program) : null;
    setText('compact-program', loading ? loading.querySelector('.pname').textContent : progName(f.plc.program));
    $('compact-program').classList.toggle('loading', !!loading);
    const note = $('switch-note');
    if (lastSwitch && f.t_ms - lastSwitch.t_ms < 30000) {
      note.hidden = false;
      // The plant holds the outputs through a switch, so the belt keeps moving. Report a belt stop only if one was seen.
      const stop = beltStops.find(st => st.from <= lastSwitch.t_ms + 1000 && st.from >= lastSwitch.t_ms - 3000);
      const pause = eventList.slice().reverse().find(e => Math.abs(e.t_ms - lastSwitch.t_ms) < 5000 && /scan paused (\d+) ms/i.test(e.text));
      const ms = pause ? +/scan paused (\d+) ms/i.exec(pause.text)[1] : null;
      let belt;
      if (stop) belt = stop.to ? `The belt stopped for ${((stop.to - stop.from) / 1000).toFixed(1)} s and restarted with it.` : 'The belt is stopped.';
      else belt = ms != null ? `The scan paused ${(ms / 1000).toFixed(2)} s. The outputs kept their last values, so the belt kept moving.` : 'The outputs kept their last values, so the belt kept moving.';
      setText('switch-note', `${tr(`Switched to ${progName(lastSwitch.to).toLowerCase()} at ${clock(lastSwitch.t_ms, true)}.`)}${belt ? ' ' + tr(belt) : ''}`);
    } else note.hidden = true;

    // Scan timing
    const scanning = f.plc.state === 'RUNNING' || swapping;
    const late = f.t_ms < lateUntil;
    const sw = $('scan-word');
    sw.dataset.state = !scanning ? 'NONE' : late ? 'LATE' : 'ON_TIME';
    setText('scan-word', !scanning ? 'Not scanning' : late ? 'Late' : 'On time');
    setText('scan-period', f.plc.scan_period_us > 0 ? String(Math.round(f.plc.scan_period_us / 1000)) : '--');
    setText('scan-last', scanning && f.plc.last_scan_us > 0 ? String(Math.round(f.plc.last_scan_us)) : '--');
    setText('scan-over', String(f.plc.overruns));
    setText('scan-why', !scanning ? 'The runtime is not running a program.' : late
      ? 'A scan started over 1.5× the period after the one before.'
      : 'No late scans in the last 10 s. A scan is late when it starts over 1.5× the period after the one before.');
    drawTrend(f);

    // Supervisor
    const ss = $('sup-state');
    const recentRestart = heldForStart(f) || (restartAt != null && f.t_ms - restartAt < 10000 && f.supervisor.state === 'OK');
    ss.dataset.state = recentRestart ? 'RESTARTED' : f.supervisor.state;
    // While it waits for Start, say what the belt is doing, not that something restarted
    // The longest state word: the compact layout sets it smaller so it stays on one line (styles.css)
    ss.classList.toggle('long', heldForStart(f));
    setText('sup-state', heldForStart(f) ? 'Waiting for Start' : recentRestart ? 'Restarted' : (SUP_WORD[f.supervisor.state] || f.supervisor.state), 'state');
    setText('sup-restarts', String(f.supervisor.restarts));
    $('sup-restarts').classList.toggle('bumped', recentRestart);
    const le = f.supervisor.last_event || '';
    setText('sup-last', le ? `Last: ${cap(plain(le))}` : '');
    $('sup-last').dataset.level = /link|safe/i.test(le) && !/until start|released/i.test(le) ? 'alarm' : '';

    // Event log, newest first
    const ol = $('events');
    const evHtml = eventList.slice(-14).reverse().map(e => {
      const t = plain(e.text);
      const level = /until (an operator presses )?start/i.test(t) ? 'info'
        : /interrupted|too long|link closed|software stopped|stopped \(|unexpectedly|terminated|killed|safe|fault/i.test(t) ? 'alarm'
        : /missed|restarting/i.test(t) ? 'warn'
        : /^PLC |operator|program|start|kept moving/i.test(t) ? 'info'
        : /stopped/i.test(t) ? 'alarm' : '';
      return `<li data-level="${level}"><time>${num(clock(e.t_ms, true))}</time><span>${escapeHtml(tr(t))}</span></li>`;
    }).join('');
    if (ol.dataset.html !== evHtml) { ol.innerHTML = evHtml; ol.dataset.html = evHtml; }
    clipLog();

    const counts = { diverted: 0, missed: 0, passed: 0 };
    for (const h of history.values()) if (counts[h.result] != null) counts[h.result]++;
    setText('tally', `${counts.diverted} diverted, ${counts.missed} missed, ${counts.passed} passed`);
    // Which controller is a setup detail: no address on screen, only whether it answers
    setText('source-text', useMock ? '' : stale ? 'Controller not answering' : 'Controller connected');
  }

  // Where the gate opened for each recent box, against the gate window
  function drawStrip() {
    const s = $('fire-strip');
    const lo = layout.gate_mm - 150, hi = layout.gate_mm + 50, x0 = 20, x1 = 620;
    const X = v => x0 + ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (x1 - x0);
    const rows = [...history.values()].filter(h => h.fired != null).sort((a, b) => a.order - b.order).slice(-6);
    const key = rows.map(h => `${h.id}:${h.fired}:${h.result}`).join('|') + layout.gate_mm;
    if (s.dataset.key === key) return;
    s.dataset.key = key;
    s.textContent = '';
    const AX = 124;
    el('rect', { x: X(layout.gate_mm), y: 8, width: X(layout.gate_mm + layout.window_mm) - X(layout.gate_mm), height: AX - 8, class: 'win' }, s);
    el('line', { x1: x0, y1: AX, x2: x1, y2: AX, class: 'axis' }, s);
    for (let v = lo; v <= hi; v += 25) {
      el('line', { x1: X(v), y1: AX, x2: X(v), y2: v % 50 === 0 ? AX + 8 : AX + 4, class: 'axis' }, s);
      if (v % 50 === 0) text(X(v), AX + 28, `${v}`, 'lbl', s);
    }
    el('line', { x1: X(layout.gate_mm), y1: 4, x2: X(layout.gate_mm), y2: AX, class: 'gate' }, s);
    text(X(layout.gate_mm) - 8, 22, 'Gate', 'lbl strong', s, 'end');
    text(X(layout.gate_mm + layout.window_mm) + 8, 22, 'Window', 'lbl', s, 'start');
    const placed = [];
    rows.forEach(h => {
      const x = X(h.fired);
      let lane = 0;
      while (placed.some(p => p.lane === lane && Math.abs(p.x - x) < 32)) lane++;
      placed.push({ x, lane });
      const y = AX - 20 - lane * 34;
      const g = el('g', { class: `dot ${h.result}` }, s);
      el('rect', { x: x - 14, y: y - 14, width: 28, height: 28, rx: 2 }, g);
      text(x, y + 6, String(h.id), 'id', g);
    });
  }

  // Compact layout: the last three boxes as result chips
  function drawRecent() {
    const ul = $('recent');
    const rows = [...history.values()].filter(h => h.result === 'missed' || h.result === 'diverted' || h.result === 'passed').sort((a, b) => a.order - b.order).slice(-3);
    const html = rows.length ? rows.map(h => {
      const err = h.fired != null ? h.fired - layout.gate_mm : null;
      const how = err == null ? '' : onTarget(err) ? offset(err) : offBy(err);
      return `<li data-result="${h.result}"><span class="chip ${h.result}">${tr(`Box ${h.id} ${resultWord(h.result).toLowerCase()}`)}</span> <span class="how">${tr(how)}</span></li>`;
    }).join('') : `<li class="empty">${tr('No boxes at the gate yet')}</li>`;
    if (ul.dataset.html !== html) { ul.innerHTML = html; ul.dataset.html = html; }
  }

  // Scan time trend. A stretch with no scans is left as a gap, not joined up.
  function drawTrend(f) {
    const s = $('scan-trend');
    if (!trend.length) { s.textContent = ''; setText('scan-max', '--'); return; }
    const max = Math.max(...trend.map(p => p.us));
    const top = Math.max(100, Math.ceil(max * 1.25 / 50) * 50);
    const span = Math.min(30000, Math.max(5000, f.t_ms - trend[0].t));
    const t0 = f.t_ms - span;
    const segs = [[]];
    trend.forEach((p, i) => {
      if (i && p.t - trend[i - 1].t > 500) segs.push([]);
      segs[segs.length - 1].push(`${(((p.t - t0) / span) * 300).toFixed(1)},${(60 - (p.us / top) * 56).toFixed(1)}`);
    });
    s.textContent = '';
    for (const seg of segs) el('polyline', { points: seg.join(' ') }, s);
    setText('scan-span', `Scan time, last ${Math.round(span / 1000)} s`);
    setText('scan-max', `highest ${Math.round(max)} µs`);
  }

  // Event log: show only whole rows
  function clipLog() {
    const ol = $('events');
    for (const li of ol.children) li.hidden = false;
    const bottom = ol.getBoundingClientRect().bottom;
    let cut = false;
    for (const li of ol.children) {
      if (cut || li.getBoundingClientRect().bottom > bottom + 1) { cut = true; li.hidden = true; }
    }
  }
  if (document.fonts) document.fonts.ready.then(() => { if (lastFrame) render(lastFrame, false); clipLog(); });
  addEventListener('resize', clipLog);

  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function onState(f, silent) {
    if (f === null) { reset(); return; }
    // The plant restarted (belt travel went back): box numbers start again, so drop the old history
    if (prev && f.belt.pos_mm < prev.belt.pos_mm - 1) reset();
    lastUpdateAt = Date.now();
    lastFrame = f;
    ingest(f);
    if (!silent) render(f, false);
  }

  setInterval(() => {
    if (lastFrame && Date.now() - lastUpdateAt > CFG.staleAfterS * 1000) render(lastFrame, true);
  }, 1000);

  buildLine();
  render(null, false);

  // Start button
  let mock = null;
  $('start').addEventListener('click', () => {
    const msg = $('start-msg');
    msg.textContent = '';
    if (mock) { mock.pressStart(); return; }
    fetch('/api/start', { method: 'POST' })
      .then(r => { if (!r.ok) throw new Error(String(r.status)); })
      .catch(() => {
        msg.textContent = tr('The controller did not take the Start request. Check the connection, then press Start again.');
        if (lastFrame) render(lastFrame, false);
      });
  });

  if (useMock) {
    setPlant(q.get('plant') || 'sim');
    mock = window.HmiMock.start(onState);
  } else {
    fetch('/api/state', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(f => onState(f, false))
      .catch(() => {});
    // Line geometry, read once
    fetch('/api/config', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(c => {
        const m = { sensor_to_gate_mm: 'gate_mm', divert_window_mm: 'window_mm', box_len_mm: 'box_mm', belt_len_mm: 'belt_mm', infeed_mm: 'infeed_mm', box_start_mm: 'box_start_mm' };
        for (const k in m) if (typeof c[k] === 'number') layout[m[k]] = c[k];
        if (typeof c.plant === 'string') setPlant(c.plant);
        buildLine();
        if (lastFrame) render(lastFrame, false);
      })
      .catch(() => {});
    const es = new EventSource('/api/events');
    const handle = ev => { try { onState(JSON.parse(ev.data), false); } catch (e) { /* skip a malformed frame */ } };
    es.addEventListener('state', handle);
    es.onmessage = handle;
  }
})();
