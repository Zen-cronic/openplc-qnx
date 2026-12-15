// The plant view: one canvas and the DOM around it (headline, tags, card, overview, paper records).
import * as THREE from 'three';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { MACHINES, byId } from './layout.js';
import { world, out, int16 } from './world.js';
import { C } from './mats.js';
import { Plant } from './Plant.jsx';
import { CameraRig, restOf } from './Camera.jsx';
import { buildItems, hoverLine } from './cards.js';
import { FR, L, said } from './lang.js';

// Conveyor 1, its four stations, the ten recorded machines and the controller, then the whole floor (the floor view's order)
// Conveyor 1's state in the same words as the page beside it
const stateWord = ({ level, word }) => (level === 'alarm' ? L('Outputs off', 'Sorties coupées') : level === 'info' ? L('Waiting for Start', 'En attente de Marche') : level === 'warn' ? said(word) : L('Running', 'En marche'));
const TOUR = ['line', 'modbus', 'access', 'trace', 'soak', 'garage', 'sorting', 'semaforo', 'packaging', 'tank', 'inspection', 'centrifuge', 'conveyor', 'startup', 'elevator', 'controller'];
const TOUR_MS = 6500;
const COUNTS = (() => {
  const machines = MACHINES.filter(m => !m.station && m.id !== 'controller');
  return { machines: machines.length, recorded: MACHINES.filter(m => m.group === 'recorded').length + 1 };
})();

// The clock and Conveyor 1's view, advanced once per frame before every part reads them
function Clock({ replay, playing, onC1 }) {
  const last = useRef('');
  useFrame((_, delta) => {
    world.dt = playing ? Math.min(delta, 0.1) : 0;
    world.t += world.dt;
    world.playing = playing;
    if (replay) world.c1 = replay.at(world.c1Offset + world.t * 1000);
    // Tell the page when Conveyor 1's motor, gate or state changes, so its own readout can follow
    const v = world.c1;
    if (v && onC1) { const s = { motor: !!v.frame[2], gate: !!v.frame[3], level: v.words.level, word: v.words.word }, k = `${s.motor}${s.gate}${s.level}`; if (k !== last.current) { last.current = k; onC1(s); } }
  }, -1);
  return null;
}
// Tags and the leader line follow their machines on screen. Writes styles directly, no React render.
function Projector({ tags, leader, cardRef, layout }) {
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    for (const [id, node] of tags.current) {
      const a = world.anchors.get(id); if (!a || !node) continue;
      v.copy(a).project(camera);
      const behind = v.z > 1, x = (v.x * 0.5 + 0.5) * size.width, y = (-v.y * 0.5 + 0.5) * size.height;
      node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      node.dataset.off = behind || x < -40 || x > size.width + 40 ? '1' : '';
      const hov = world.hover === id ? '1' : '';
      if (node.dataset.hover !== hov) node.dataset.hover = hov;
      if (id === world.selected && leader.current) {
        const line = leader.current, card = cardRef.current;
        if (card && layout === 'wide' && !behind) {
          const r = card.getBoundingClientRect(), host = card.offsetParent.getBoundingClientRect();
          const cx = Math.min(Math.max(x, r.left - host.left), r.right - host.left), cy = Math.min(Math.max(y, r.top - host.top), r.bottom - host.top);
          line.setAttribute('x1', x); line.setAttribute('y1', y); line.setAttribute('x2', cx); line.setAttribute('y2', cy);
          line.style.visibility = 'visible';
        } else line.style.visibility = 'hidden';
      }
    }
  });
  return null;
}

// A station's short label on the floor
const TAGS = { modbus: 'Lectures Modbus', access: 'Permissions', trace: 'Trace du noyau', soak: 'Test d’arrêt' };
const tagOf = m => m.tag && L(m.tag, TAGS[m.id]);

function Pill({ row, pills }) {
  if (!row.status) return null;
  return <span className="pl-pill" data-status={row.status}>{pills[row.status]} {row.date}</span>;
}

// The friendly name of each recorded output, as the landing page's machine list names them
const OUTPUTS = {
  packaging: [['Motor_1', L('Belt', 'Convoyeur')], ['Linear_actuator', L('Pusher', 'Poussoir')], ['Filling_Process', L('Filling', 'Remplissage')], ['LED', L('Lamp', 'Voyant')]],
  sorting: [['CONV_MOTOR_1', L('Belts', 'Convoyeurs')], ['REJECT_SOL', L('Reject', 'Rejet')], ['FAULT_LAMP', L('Fault lamp', 'Voyant de défaut')]],
  garage: [['motor_up', L('Up', 'Montée')], ['motor_down', L('Down', 'Descente')], ['open_lamp', L('Open lamp', 'Voyant ouvert')], ['shut_lamp', L('Shut lamp', 'Voyant fermé')], ['ajar_lamp', L('Ajar lamp', 'Voyant entrouvert')]],
  semaforo: [['H1', L('Red', 'Rouge')], ['H2', L('Yellow', 'Jaune')], ['H3', L('Green', 'Vert')], ['H4', L('Walk', 'Piétons')]],
  // The tank program declares its level as INT with no unit, so the card shows the signed raw value. Its gauge reads 0 to 200.
  tank: [['level_hmi', L('Level, raw value', 'Niveau, valeur brute'), 'int16'], ['pump_out', L('Pump', 'Pompe')]],
  inspection: [['green_out', L('Pass lamp', 'Voyant conforme')], ['red_out', L('Fail lamp', 'Voyant non conforme')]],
  centrifuge: [['bCentrifugeStatus', L('Status lamp', 'Voyant d’état')]],
  conveyor: [['Warning_Horn', L('Horn', 'Avertisseur')], ['Motor', L('Motor', 'Moteur')], ['Run_Lamp', L('Run lamp', 'Voyant de marche')]],
  startup: [['Motor_1', L('Pump 1', 'Pompe 1')], ['Motor_2', L('Pump 2', 'Pompe 2')]],
  elevator: [['PUB_CURRENT_FLOOR', L('Floor', 'Étage'), 'num'], ['PUB_ELEVATOR_MOVING', L('Moving', 'En mouvement')], ['CALL_FLOOR_1', L('Call 1', 'Appel 1')], ['CALL_FLOOR_2', L('Call 2', 'Appel 2')], ['CALL_FLOOR_3', L('Call 3', 'Appel 3')]],
};
// A recorded machine's outputs now, On or Off (or the number, for a level or a floor), from its recording
function Outputs({ id, playing }) {
  const list = OUTPUTS[id] ?? [];
  const read = () => list.map(([k, , num]) => (num === 'int16' ? int16(Number(out(id, k))) : num ? Number(out(id, k)) : !!out(id, k)));
  const [on, set] = useState(read);
  useEffect(() => {
    let raf, last = '';
    const tick = () => { const v = read(), key = v.join(); if (key !== last) { last = key; set(v); } if (playing) raf = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [id, playing]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list.length) return null;
  return (
    <div className="pl-outs">
      <p className="pl-outs-h">{L('Outputs now', 'Sorties en ce moment')}</p>
      <ul>{list.map(([k, label, num], i) => <li key={k} data-on={on[i] && !num ? '1' : ''} data-num={num ? '1' : ''} data-wide={num === 'int16' ? '1' : ''}><i aria-hidden="true" />{label}<b>{num ? on[i] : on[i] ? L('On', 'Activé') : L('Off', 'Désactivé')}</b>{num === 'int16' && (on[i] < 0 || on[i] > 200) && <small>{L('A test value out of range', 'Une valeur de test hors plage')}</small>}</li>)}</ul>
    </div>
  );
}

function Card({ item, data, onClose, onRecord, zoomed, onZoom, cardRef, c1, lineHref, playing }) {
  const head = useRef();
  useEffect(() => { head.current?.focus({ preventScroll: true }); }, [item.id]);
  const action = item.action === 'github' && item.records?.[0]
    ? <a className="pl-btn pl-primary" href={data.repo + data.records[item.records[0]].file}>{L('Open the record on GitHub', 'Ouvrir le relevé sur GitHub')}</a>
    : item.action === 'try' ? <a className="pl-btn pl-primary" href={lineHref}>{L('Open the termination demo', 'Ouvrir la démo d’arrêt forcé')}</a> : null;
  const kind = item.group === 'scenery' ? `${L('Scenery', 'Décor')}, ${item.kind.toLowerCase()}` : item.group === 'recorded' && item.author ? `${L('Program by', 'Programme de')} ${item.author}` : item.kind;
  const hasMore = item.rows.length > 0 || item.id === 'line';
  return (
    <aside className="pl-card" ref={cardRef} aria-labelledby="pl-card-name" data-group={item.group}>
      <header>
        <p className="pl-kind">{kind}</p>
        <h2 id="pl-card-name" tabIndex={-1} ref={head}>{item.name}</h2>
        <button type="button" className="pl-btn" onClick={onClose}>{L('Close', 'Fermer')}</button>
      </header>
      <div className="pl-body">
        {(item.id === 'line' || item.id === 'controller') && c1}
        {item.group === 'recorded' && <Outputs id={item.id} playing={playing} />}
        {item.big && <p className="pl-big"><b>{item.big.value}</b> <span>{item.big.label}</span></p>}
        <p className="pl-verdict">{item.verdict}</p>
        {hasMore && (
          <details className="pl-more">
          <summary>{item.more ?? L('Check results and records', 'Résultats et relevés')}</summary>
          {item.id === 'line' && <p className="pl-watch">{L('When the runtime is terminated, the motor stops, the gate closes, and the belt waits until the recorded run presses Start, about 6 s later. The lines beside it keep moving.', 'Quand on force l’arrêt du runtime, le moteur s’arrête, le volet se ferme et le convoyeur attend que l’on appuie sur Marche dans l’essai enregistré, environ 6\u00a0s plus tard. Les lignes voisines continuent de tourner.')}</p>}
          <dl className="pl-rows">
            {item.rows.map((r, i) => (
              <div key={i}><dt>{r.category}</dt><dd>{r.result}</dd><Pill row={r} pills={data.pills} /></div>
            ))}
          </dl>
        {item.pending && <p className="pl-pending"><b>{item.pending.title}</b> {item.pending.note}</p>}
        {(item.records || []).map(id => data.records[id] && (
          <button key={id} type="button" className="pl-btn pl-record-btn" onClick={() => onRecord(id)}>{L('Read the record: ', 'Lire le relevé\u00a0: ')}{FR ? data.records[id].title.charAt(0).toLowerCase() + data.records[id].title.slice(1) : data.records[id].title.toLowerCase()}</button>
        ))}
          </details>
        )}
      </div>
      <footer>
        {action}
        <button type="button" className="pl-btn" onClick={onZoom}>{zoomed ? L('Whole floor', 'Toute l’usine') : L('Look closer', 'Voir de plus près')}</button>
      </footer>
    </aside>
  );
}

// The status word a list row shows. Only words that carry meaning: Passed, So far and Finding, one hue each.
const LIST_STATUS = ['finding', 'interim', 'passed'];
const listStatus = it => LIST_STATUS.find(s => it.rows.some(r => r.status === s));
// "All MIT licence except Centrifuge, Apache-2.0", read from the recordings, not written by hand
function licenceLine(list) {
  const count = new Map();
  for (const it of list) if (it.licence) count.set(it.licence, (count.get(it.licence) ?? 0) + 1);
  const [main] = [...count].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (!main) return '';
  const rest = list.filter(it => it.licence && it.licence !== main);
  if (FR) return rest.length ? `Licence ${main} pour tous, sauf ${rest.map(it => `${it.name} (${it.licence})`).join(' et ')}.` : `Licence ${main} pour tous.`;
  return rest.length ? `All ${main} licence except ${rest.map(it => `${it.name}, ${it.licence}`).join(' and ')}.` : `All ${main} licence.`;
}

// "423 of 423" in the cards' own language
const OF = L(' of ', ' sur ');

function Overview({ data, items, onPick, onClose }) {
  const ref = useRef();
  useEffect(() => { const d = ref.current; d.showModal(); const c = () => onClose(); d.addEventListener('close', c); return () => d.removeEventListener('close', c); }, [onClose]);
  const pick = id => { ref.current.close(); onPick(id); };
  const get = ids => ids.map(id => items.get(id)).filter(Boolean);
  const records = get(['line', 'controller', 'soak', 'trace', 'access', 'modbus']);
  const recorded = get(MACHINES.filter(m => m.group === 'recorded').map(m => m.id));
  const scenery = get(MACHINES.filter(m => m.group === 'scenery').map(m => m.id));
  const names = scenery.map((it, i) => (i ? it.name.charAt(0).toLowerCase() + it.name.slice(1) : it.name));
  return (
    <dialog className="pl-overview" ref={ref} aria-labelledby="pl-ov-h">
      <header><h2 id="pl-ov-h">{L('All machines', 'Toutes les machines')}</h2><button type="button" className="pl-btn" onClick={() => ref.current.close()}>{L('Close', 'Fermer')}</button></header>
      <p className="pl-note">{L('Pick a number or a machine to show it on the floor and open its card, with the dates and records.', 'Choisissez un chiffre ou une machine pour la voir dans l’usine et ouvrir sa fiche, avec les dates et les relevés.')}</p>
      <div className="pl-counts">
        {data.counts.map(c => (
          <button key={c.item} type="button" className="pl-count" onClick={() => pick(c.item)}>
            <b>{c.value.split(OF)[0]}{c.value.includes(OF) && <small>{OF}{c.value.split(OF)[1]}</small>}</b><span>{c.label}</span>
          </button>
        ))}
      </div>
      <section>
        <h3>{L('Conveyor 1 and its records', 'Le Convoyeur 1 et ses relevés')}</h3>
        <ul className="pl-list">
          {records.map(it => {
            const st = listStatus(it);
            return (
              <li key={it.id}>
                <button type="button" onClick={() => pick(it.id)}>
                  <b>{it.name}</b><span>{it.kind}</span>
                  {st && <i className="pl-word" data-status={st}>{data.pills[st]}</i>}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="pl-note">{L('Passed: the check is finished and passed. Finding: a problem a check found that is still open. Rows without a word are records with nothing to pass or fail.', 'Réussi\u00a0: la vérification est terminée et réussie. Constat\u00a0: un problème trouvé par une vérification et encore ouvert. Une ligne sans mention est un relevé sans réussite ni échec.')}</p>
      </section>
      <section>
        <h3>{L('Programs by other people, recorded on QNX and replayed', 'Programmes d’autres personnes, enregistrés sous QNX et rejoués ici')}</h3>
        <ul className="pl-list pl-list-2">
          {recorded.map(it => (
            <li key={it.id}><button type="button" onClick={() => pick(it.id)}><b>{it.name}</b><span>{L('by', 'de')} {it.author}</span></button></li>
          ))}
        </ul>
        <p className="pl-note">{L('All ten matched the expected values at every scan on QNX.', 'Les dix ont donné les valeurs attendues à chaque cycle sous QNX.')} {licenceLine(recorded)}</p>
      </section>
      <section>
        <h3>{L('Scenery', 'Décor')}</h3>
        <p className="pl-note">{names.join(', ')}. {L('They move on a loop with no PLC behind them.', 'Ces éléments bougent en boucle, sans automate pour les commander.')}</p>
      </section>
    </dialog>
  );
}

function Record({ data, id, onClose }) {
  const ref = useRef(), r = data.records[id], href = data.repo + r.file;
  useEffect(() => { const d = ref.current; d.showModal(); const c = () => onClose(); d.addEventListener('close', c); return () => d.removeEventListener('close', c); }, [onClose]);
  return (
    <dialog className="pl-record" ref={ref} aria-labelledby="pl-rec-h">
      <div className="pl-file"><span>{r.file.split('/').at(-1)}</span><a className="pl-btn" href={href}>{L('Open on GitHub', 'Ouvrir sur GitHub')}</a><button type="button" className="pl-btn" onClick={() => ref.current.close()}>{L('Close', 'Fermer')}</button></div>
      <article className="pl-paper">
        <header><h2 id="pl-rec-h">{r.title}</h2><span>{r.id}</span></header>
        <dl>{r.fields.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <h3>{r.checks_title}</h3>
        <ul>{r.checks.map(c => <li key={c}><svg viewBox="0 0 20 20" aria-hidden="true"><polyline points="2,10 8,16 18,4" /></svg><span>{c}</span></li>)}</ul>
        {r.timeline && (<><h3>{r.timeline_title}</h3><table><tbody>{r.timeline.map(([t, e]) => <tr key={t + e}><th>{t}</th><td>{e}</td></tr>)}</tbody></table></>)}
        <h3>{L('Findings', 'Constats')}</h3>
        <div className="pl-findings">{r.findings.map(f => <p key={f}>{f}</p>)}</div>
      </article>
    </dialog>
  );
}

// Conveyor 1's state in the page's words, from the recording. 'big' is the card's state block: the state word large,
// one line under it, and the motor and gate. The box count goes in the card's expand.
const SUB = { alarm: L('The controller has stopped.', 'L’automate s’est arrêté.'), info: L('The controller is back. A person must press Start.', 'L’automate a redémarré. Une personne doit appuyer sur Marche.') };
function useC1(replay, playing) {
  const [s, set] = useState(null);
  useEffect(() => {
    let raf, last = '';
    const read = v => ({ ...v.words, diverted: v.diverted, motor: !!v.frame[2], gate: !!v.frame[3] });
    const tick = () => { const v = world.c1; if (v) { const key = v.words.word + v.words.line + v.diverted + v.frame[2] + v.frame[3]; if (key !== last) { last = key; set(read(v)); } } raf = requestAnimationFrame(tick); };
    if (playing) tick(); else { const v = world.c1 || replay?.at(world.c1Offset); if (v) set(read(v)); }
    return () => cancelAnimationFrame(raf);
  }, [playing, replay]);
  return s;
}
const stillAt = () => { const s = Math.round(world.c1Offset / 1000 + world.t); return L(`A still picture of the recorded run, ${s} s in.`, `Une image fixe de l’essai enregistré, à ${s}\u00a0s.`); };
function C1State({ replay, playing, still, big }) {
  const s = useC1(replay, playing);
  if (!s) return null;
  if (big) return (
    <div className="pl-state" data-level={s.level} aria-live="polite">
      <p className="pl-state-word"><i aria-hidden="true" />{stateWord(s)}</p>
      <p className="pl-state-line">{s.level === 'none' ? (still ? stillAt() : `${L('Boxes sent to the chute so far:', 'Boîtes déviées vers le bac jusqu’ici\u00a0:')} ${s.diverted}`) : SUB[s.level] ?? said(s.line)}</p>
      <ul className="pl-coils">
        <li data-on={s.motor ? '1' : ''}>{s.motor ? L('Motor on', 'Moteur en marche') : L('Motor off', 'Moteur arrêté')}</li>
        <li data-on={s.gate ? '1' : ''}>{s.gate ? L('Gate open', 'Volet ouvert') : L('Gate closed', 'Volet fermé')}</li>
      </ul>
    </div>
  );
  return (
    <div className="pl-c1" data-level={s.level} aria-live="polite">
      <p><b>{L('Conveyor 1:', 'Convoyeur 1\u00a0:')} {FR ? said(s.word).toLowerCase().replace('marche', m => (s.level === 'info' ? 'Marche' : m)) : s.word}.</b>{s.line && !still ? ` ${said(s.line)}` : ''}</p>
      {still && <p className="pl-c1-count">{stillAt()}</p>}
      <p className="pl-c1-count">{L('Boxes the gate has sent to the chute so far:', 'Boîtes déviées vers le bac par le volet jusqu’ici\u00a0:')} <b>{s.diverted}</b></p>
    </div>
  );
}
export function App({ data, replay, programs, opts }) {
  const root = useRef(), cardRef = useRef(), leader = useRef(), tags = useRef(new Map());
  const reducedQ = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), []);
  const [reducedPref, setReduced] = useState(reducedQ.matches);
  // With reduced motion the plant stays still until the reader asks it to play
  const [motionAsked, setMotionAsked] = useState(!!opts.play);
  const reduced = reducedPref && !motionAsked;
  const [paused, setPaused] = useState(!!opts.still);
  const [visible, setVisible] = useState(true);
  const [layout, setLayout] = useState(() => (innerWidth < 720 ? 'tall' : 'wide'));
  const [selected, setSelected] = useState(null);
  const [c1, setC1] = useState(null);
  const onC1 = useCallback(s => { setC1(s); opts.onC1?.(s); }, [opts]);
  const [view, setView] = useState('floor');
  const [overview, setOverview] = useState(false);
  const [record, setRecord] = useState(null);
  const [touring, setTouring] = useState(!!opts.film);
  const [opening, setOpening] = useState(null);
  const [focus, setFocus] = useState(null);
  const items = useMemo(() => buildItems(data, MACHINES, programs), [data, programs]);
  const coarse = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  // The wheel zooms only while the plant has focus (a click on it or Tab), so the page still scrolls past it
  const [engaged, setEngaged] = useState(false);
  const [look, setLook] = useState(null);
  const [resetKey, setResetKey] = useState(0);
  const rig = useRef(null);
  const playing = !paused && !reduced && visible;
  world.selected = selected;

  useEffect(() => { const f = () => setReduced(reducedQ.matches); reducedQ.addEventListener('change', f); return () => reducedQ.removeEventListener('change', f); }, [reducedQ]);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting && !document.hidden), { rootMargin: '80px' });
    io.observe(root.current);
    const vis = () => setVisible(!document.hidden && root.current.getBoundingClientRect().bottom > 0);
    document.addEventListener('visibilitychange', vis);
    const rs = new ResizeObserver(([e]) => setLayout(e.contentRect.width < 720 ? 'tall' : 'wide'));
    rs.observe(root.current);
    return () => { io.disconnect(); rs.disconnect(); document.removeEventListener('visibilitychange', vis); };
  }, []);
  useEffect(() => { opts.api.setStill = s => setPaused(!!s); opts.api.select = id => pick(id); }); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = useCallback((id, { fly = true } = {}) => {
    if (!items.has(id)) return;
    setSelected(id);
    if (fly) setView(id);
  }, [items]);
  const clear = useCallback(() => { setSelected(null); setView('floor'); }, []);
  const userPick = useCallback(id => { setTouring(false); pick(id); }, [pick]);
  // "Open Conveyor 1": a short card naming what opens, then the flight
  const openLine = useCallback(() => {
    setTouring(false);
    if (reduced) { pick('line'); return; }
    setOpening(L('Opening Conveyor 1, a recorded run of the OpenPLC runtime on QNX 8.0', 'Ouverture du Convoyeur 1, un essai enregistré du runtime OpenPLC sous QNX 8.0'));
    setTimeout(() => { setOpening(null); pick('line'); }, 650);
  }, [pick, reduced]);
  useEffect(() => {
    const key = e => {
      if (e.key !== 'Escape' || overview || record) return;
      if (selected) { clear(); setTouring(false); }
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [selected, overview, record, clear]);
  // Keys while the plant has focus: arrows turn and tilt, Shift with an arrow or W, A, S, D moves along the floor,
  // + and - zoom, Home or 0 goes back to the whole floor. Not inside the card or a dialog, where keys do their usual work.
  const onKey = e => {
    if (e.target.closest('.pl-card, dialog') || e.altKey || e.ctrlKey || e.metaKey || !rig.current) return;
    const r = rig.current, turn = Math.PI / 12, tilt = 0.12, k = e.key;
    const home = () => { setTouring(false); clear(); setLook(null); setResetKey(n => n + 1); };
    const act = {
      ArrowLeft: () => (e.shiftKey ? r.pan(-1, 0) : r.orbit(turn)), ArrowRight: () => (e.shiftKey ? r.pan(1, 0) : r.orbit(-turn)),
      ArrowUp: () => (e.shiftKey ? r.pan(0, 1) : r.tilt(-tilt)), ArrowDown: () => (e.shiftKey ? r.pan(0, -1) : r.tilt(tilt)),
      a: () => r.pan(-1, 0), d: () => r.pan(1, 0), w: () => r.pan(0, 1), s: () => r.pan(0, -1),
      '+': () => r.zoom(0.8), '=': () => r.zoom(0.8), '-': () => r.zoom(1.25), _: () => r.zoom(1.25),
      Home: home, 0: home,
    }[k.length === 1 ? k.toLowerCase() : k] ?? null;
    if (!act) return;
    e.preventDefault(); setTouring(false); world.userMoved = true; act();
  };
  // Tour: Conveyor 1 first, then its records, then the plant. Any click on the floor stops it.
  useEffect(() => {
    if (!touring) return;
    let i = 0; pick(TOUR[0]);
    const h = setInterval(() => {
      i += 1;
      if (i < TOUR.length) pick(TOUR[i]);
      else { clearInterval(h); clear(); setTouring(false); }
    }, TOUR_MS);
    return () => clearInterval(h);
  }, [touring, pick, clear]);

  const shown = id => {
    const m = byId.get(id);
    return id === 'line' || (m.station && layout === 'wide') || id === selected || id === focus;
  };
  const item = selected && items.get(selected);
  return (
    <div className="pl-root" ref={root} data-layout={layout} data-selected={selected || ''} data-still={playing ? '' : '1'}
      tabIndex={0} role="group" aria-roledescription={L('3D view', 'vue 3D')} aria-label={L('Plant floor. Arrow keys turn the view, Shift and an arrow moves it, plus and minus zoom, Tab moves between machines.', 'Vue de l’usine. Les flèches font tourner la vue, Maj et une flèche la déplacent, plus et moins changent le zoom, Tab passe d’une machine à l’autre.')}
      onKeyDown={onKey} onFocus={() => setEngaged(true)}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setEngaged(false); }}
      onPointerDown={e => { if (e.target.closest('.pl-canvas') && document.activeElement !== root.current) root.current.focus({ preventScroll: true }); }}>
      <Canvas className="pl-canvas" dpr={[1, 1.5]} frameloop={!visible ? 'never' : playing ? 'always' : 'demand'} shadows={{ type: THREE.PCFShadowMap }} flat
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ position: restOf(layout, opts.frame).pos, fov: restOf(layout, opts.frame).fov, near: 0.5, far: 160 }}
        onCreated={({ scene, gl }) => { scene.background = new THREE.Color(C.page); scene.fog = new THREE.Fog(C.page, 45, 95); opts.onReady?.(gl); }}
        onPointerMissed={() => { if (selected) { setTouring(false); clear(); } }}>
        <Clock replay={replay} playing={playing} onC1={onC1} />
        <Plant onPick={userPick} />
        <CameraRig view={view} layout={layout} reduced={reduced} shift={opts.shift ?? 0} frame={opts.frame} clear={opts.clear}
          look={look} resetKey={resetKey} zoom={engaged || coarse} apiRef={rig} />
        <Projector tags={tags} leader={leader} cardRef={cardRef} layout={layout} />
      </Canvas>

      <svg className="pl-leader" aria-hidden="true"><line ref={leader} /></svg>
      <div className="pl-tags" onMouseLeave={() => setFocus(null)}>
        {MACHINES.map(m => {
          const it = items.get(m.id); if (!it) return null;
          return (
            <button key={m.id} type="button" className="pl-tag" data-id={m.id} data-group={m.group} data-shown={shown(m.id) ? '1' : ''} data-sel={selected === m.id ? '1' : ''}
              ref={n => n ? tags.current.set(m.id, n) : tags.current.delete(m.id)}
              onFocus={e => { setFocus(m.id); if (e.target.matches(':focus-visible') && !selected) setLook(m.id); }} onBlur={() => setFocus(null)} onMouseEnter={() => setFocus(m.id)} onClick={() => userPick(m.id)}>
              <span className="pl-tag-name">{tagOf(m) && !(selected === m.id || focus === m.id) ? tagOf(m) : it.name}</span>
              {m.id === 'line' && c1 && <span className="pl-tag-state" data-level={c1.level}>{stateWord(c1)}</span>}
              <span className="pl-tag-line">{hoverLine(m.id, m.group)}</span>
            </button>
          );
        })}
      </div>

      {opts.headline !== false && (
        <div className="pl-top">
          <p className="pl-eyebrow">{L(`Plant floor, ${COUNTS.machines} machines, ${COUNTS.recorded} of them replaying QNX recordings`, `Usine de ${COUNTS.machines} machines, dont ${COUNTS.recorded} rejouent des enregistrements QNX`)}</p>
          <h2 className="pl-h">{L('Click a machine.', 'Cliquez sur une machine.')}</h2>
          <p className="pl-lead">{L('Conveyor 1 replays this project’s OpenPLC program, recorded on QNX 8.0. Ten machines replay programs by other people. The rest is scenery with no PLC behind it.', 'Le Convoyeur 1 rejoue le programme OpenPLC de ce projet, enregistré sous QNX 8.0. Dix machines rejouent des programmes d’autres personnes. Le reste est un décor sans automate.')}</p>
          <button type="button" className="pl-btn pl-primary pl-open" onClick={openLine}>{L('Open Conveyor 1', 'Ouvrir le Convoyeur 1')}</button>
        </div>
      )}
      <div className="pl-views" role="group" aria-label={L('Plant view', 'Vue de l’usine')}>
        <button type="button" className="pl-btn" aria-pressed={view === 'floor' && !selected} onClick={() => { setTouring(false); clear(); }}>{L('Whole floor', 'Toute l’usine')}</button>
        <button type="button" className="pl-btn" aria-pressed={touring} onClick={() => setTouring(t => !t)}>{touring ? L('Stop tour', 'Arrêter la visite') : L('Tour', 'Visite')}</button>
        <button type="button" className="pl-btn" aria-haspopup="dialog" onClick={() => { setTouring(false); setOverview(true); }}>{L('All machines', 'Toutes les machines')}</button>
        {reducedPref && <button type="button" className="pl-btn" aria-pressed={motionAsked} onClick={() => setMotionAsked(v => !v)}>{motionAsked ? L('Hold still', 'Figer') : L('Play', 'Animer')}</button>}
      </div>
      <div className="pl-hint">
        <p>{coarse ? L('Drag to turn. Pinch to zoom. Tap a machine.', 'Glissez pour tourner. Pincez pour zoomer. Touchez une machine.') : L('Drag to turn, right-drag to move. Click a machine. Esc to go back.', 'Glissez pour tourner, bouton droit pour déplacer. Cliquez sur une machine. Échap pour revenir.')}</p>
        {!coarse && <p>{engaged ? L('Scroll to zoom. Arrow keys turn, Shift and arrow keys move, Home goes back.', 'Molette pour zoomer. Les flèches tournent la vue, Maj et les flèches la déplacent, Début pour la vue initiale.') : L('Click the floor to zoom with the scroll wheel and use the arrow keys.', 'Cliquez dans l’usine pour zoomer avec la molette et utiliser les flèches.')}</p>}
        {opts.note !== false && <p>{L('A replay in your browser, not a live QNX machine.', 'Un essai rejoué dans votre navigateur, pas une machine QNX en direct.')}</p>}
      </div>
      {opts.status !== false && !selected && <C1State replay={replay} playing={playing} still={!playing} />}

      {item && <Card item={item} data={data} cardRef={cardRef} onClose={() => { setTouring(false); clear(); }} onRecord={setRecord}
        zoomed={view === selected} onZoom={() => setView(v => (v === selected ? 'floor' : selected))} lineHref={opts.lineHref ?? '#line'}
        playing={playing} c1={<C1State replay={replay} playing={playing} still={!playing} big />} />}
      {overview && <Overview data={data} items={items} onPick={userPick} onClose={() => setOverview(false)} />}
      {record && <Record data={data} id={record} onClose={() => setRecord(null)} />}
      {opening && <div className="pl-opening" role="status"><p>{opening}</p><i /></div>}
    </div>
  );
}
