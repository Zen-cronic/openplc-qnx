// 3D plant view: what the state document says, in words. Used by the 3D view and the floor view.
//
// cfg: the line geometry (sensor_to_gate_mm). PROGRAMS: display names of the program ids (config.js).
export function createWords(cfg, PROGRAMS) {
  // What is happening, as on the operator screen
  function momentOf(s) {
    if (s.supervisor.state === 'SAFE_STATE' && s.plc.state === 'RUNNING' && !s.belt.running && /until start/i.test(s.supervisor.last_event)) return 'waiting-start';
    if (s.supervisor.state === 'SAFE_STATE' || s.plc.state === 'FAULT') return 'safe-state';
    if (s.supervisor.state === 'RESTARTING') return 'restarting';
    if (s.plc.state === 'TRANSITIONING') return 'switching';
    return s.plc.state === 'STOPPED' ? 'stopped' : 'running';
  }

  // The stop, the controller coming back, and Start, from the controller's own event log. Times count from the stop.
  function storyOf(s) {
    const last = [...s.events].reverse().find(e => /link to \/dev\/plc closed|Runtime stopped/i.test(e.text));
    if (!last) return {};
    const stop = s.events.find(e => /link to \/dev\/plc closed/i.test(e.text) && e.t_ms <= last.t_ms && last.t_ms - e.t_ms < 1000) || last;
    const back = s.events.find(e => e.t_ms > stop.t_ms && /^Runtime restarted\. Outputs held/i.test(e.text));
    const start = back && s.events.find(e => e.t_ms > back.t_ms && /Start pressed|pressed Start|Outputs released/i.test(e.text));
    const since = e => e && `${((e.t_ms - stop.t_ms) / 1000).toFixed(1)} s`;
    return { stop, back, start, stopAt: since(stop), backAt: since(back), startAt: since(start) };
  }

  const AFTER_START_MS = 5000, RESULT_MS = 2500, CHANGED_MS = 3000;
  function wordsFor(s) {
    const moment = momentOf(s), story = storyOf(s), out = { moment, level: 'none', word: '', line: '', steps: [], miss: null };
    const stopStep = [story.stopAt, 'Controller stopped. Outputs safe.'], backStep = [story.backAt, 'Controller back. Belt stays stopped.'];
    if (moment === 'safe-state' || moment === 'restarting') {
      Object.assign(out, { level: 'alarm', word: 'Controller stopped', line: `Outputs safe. ${s.belt.running ? 'Motor on' : 'Motor off'}, gate ${s.gate.cmd === 'divert' ? 'open' : 'closed'}.`, steps: [['Next', 'Belt stays stopped until Start.']] });
    } else if (moment === 'waiting-start') {
      Object.assign(out, { level: 'info', word: 'Waiting for Start', steps: [...(story.back ? [stopStep, backStep] : []), ['Next', 'Press Start on the operator screen.']] });
    } else if (moment === 'running') {
      const last = s.boxes.filter(b => b.fired_at_mm != null && b.result !== 'pending').at(-1);
      out.word = 'Running'; out.line = s.belt.running ? 'The belt is moving.' : 'The belt is stopped.';
      // The pause for a program change is too short to read, so its note stays for CHANGED_MS after it ends, in the past
      // tense. The plant's own event says whether the belt kept moving. A newer box result ends it sooner.
      const changed = [...s.events].reverse().find(e => /^Program changed\./.test(e.text));
      const recentChange = changed && s.t_ms >= changed.t_ms && s.t_ms - changed.t_ms < CHANGED_MS
        && !s.events.some(e => e.t_ms > changed.t_ms && /^Box \d+ (diverted|missed|passed)/.test(e.text));
      if (story.start && s.t_ms - story.start.t_ms < AFTER_START_MS) Object.assign(out, { line: '', steps: [stopStep, backStep, [story.startAt, 'Start pressed. Belt running.']] });
      else if (recentChange) out.line = /belt kept moving/i.test(changed.text) && s.belt.running ? 'Program changed. Belt kept moving.' : 'Program changed.';
      else if (last && last.result === 'missed') {
        const off = Math.round(last.fired_at_mm - cfg.sensor_to_gate_mm);
        Object.assign(out, { level: 'warn', word: `Box ${last.id} missed`, line: `The gate opened ${Math.abs(off)} mm too ${off < 0 ? 'early' : 'late'}.`, miss: last.fired_at_mm });
      } else if (last && s.events.some(e => s.t_ms - e.t_ms < RESULT_MS && e.text.startsWith(`Box ${last.id} diverted`))) out.line = `Box ${last.id} diverted. Gate on target.`;
    } else {
      out.word = moment === 'switching' ? 'Loading a program' : 'Program paused'; out.line = s.belt.running ? 'The belt keeps moving.' : 'The belt is stopped.';
    }
    return out;
  }

  // The rung that sets the gate output. gate.cmd is the output after the safe latch, so it equals the rung's coil only while
  // nothing overrides the outputs. Then an open gate means every contact on the rung is on, and the whole rung is lit.
  const RULE = { gate_position: () => `Opens the gate after ${cfg.sensor_to_gate_mm} mm of belt travel`, gate_time: () => 'Opens the gate 1.5 s after a box arrives' };
  let lastProgram = '';   // a stopped controller reports no program, so its rung stays in view, unlit
  function rungFor(s, moment) {
    const running = s.plc.state === 'RUNNING', program = running ? s.plc.program : '';
    if (program) lastProgram = RULE[program] ? program : '';
    const shown = { program: lastProgram, power: moment === 'running' && s.gate.cmd === 'divert', name: PROGRAMS[program] || program, text: '' };
    if (program) shown.text = moment === 'waiting-start' ? 'Program runs. Motor and gate wait for Start.' : RULE[program]?.() || '';
    else if (moment === 'switching' || moment === 'stopped') shown.name = 'Loading a program';
    else Object.assign(shown, { name: 'No program running', text: lastProgram ? `${PROGRAMS[lastProgram]} stopped with the controller` : '' });
    return shown;
  }

  return { momentOf, storyOf, wordsFor, rungFor };
}
