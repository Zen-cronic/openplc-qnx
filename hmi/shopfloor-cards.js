// Loaded by the standalone floor on demand. The replay and the scene own the clock.
import './i18n.js';
const { tr, href, on: french } = globalThis.HMI_I18N;

const RATE_WORDS = { 0.5: 'half', 0.25: 'a quarter of', 0.2: 'a fifth of' };
const el = (tag, text = '', cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });
const button = (text, cls) => Object.assign(el('button', text, cls), { type: 'button' });
const link = (text, href, cls) => Object.assign(el('a', text, cls), { href });

// A small chart of every output over the whole recording, for the programs too short or sparse to move a machine:
// one row per output, on and off as a step line, a number as a step line on its own scale, and a mark at the scan that
// is playing.
const SVG = 'http://www.w3.org/2000/svg';
function trendChart(replay, rows, W) {
  const LABEL = french ? 230 : 190, BIT = 26, NUM = 64, GAP = 8, x = i => LABEL + (W - LABEL) * i / replay.scans;
  const svg = document.createElementNS(SVG, 'svg'), node = (tag, attrs, parent = svg) => { const n = document.createElementNS(SVG, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
  let y = 4;
  for (const [label, name, kind, range] of rows) {
    const h = kind === 'num' ? NUM : BIT, pts = [], lo = range?.[0] ?? 0, hi = range?.[1] ?? 1;
    const fy = v => y + h - 4 - (h - 8) * (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo);
    let off = false;
    for (let i = 0; i < replay.scans; i++) { const v = Number(replay.atScan(i)(name)); if (v > hi || v < lo) off = true; const py = fy(kind === 'bit' ? (v ? 1 : 0) : v); if (i) pts.push(`H${x(i).toFixed(1)}`); pts.push(`${i ? 'V' : `M${x(0)} `}${py.toFixed(1)}`); }
    pts.push(`H${W}`);
    node('line', { x1: LABEL, x2: W, y1: y + h - 4, y2: y + h - 4, class: 'base' });
    node('path', { d: pts.join(''), class: 'trace' });
    const t = node('text', { x: 0, y: y + h / 2 + 7 }); t.textContent = tr(label);
    if (kind === 'num') { const a = node('text', { x: LABEL - 8, y: y + 14, class: 'scale' }); a.textContent = off ? `${hi}+` : String(hi); const b = node('text', { x: LABEL - 8, y: y + h - 4, class: 'scale' }); b.textContent = String(lo); }
    y += h + GAP;
  }
  const secs = replay.span_ms / 1000, axis = node('text', { x: W, y: y + 18, class: 'axis' });
  axis.textContent = tr(`${secs < 10 ? secs.toFixed(1) : Math.round(secs)} s recorded`);
  const a0 = node('text', { x: W < 375 ? 0 : LABEL, y: y + 18, class: 'axis start' }); a0.textContent = tr('0 s');
  const cursor = node('line', { x1: 0, x2: 0, y1: 0, y2: y, class: 'cursor' });
  svg.setAttribute('viewBox', `0 0 ${W} ${y + 26}`); svg.setAttribute('class', 'trend'); svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', tr(`Outputs over the ${secs.toFixed(1)} s recording: ${rows.map(r => tr(r[0])).join(', ')}`));
  svg.at = scan => cursor.setAttribute('transform', `translate(${x(scan).toFixed(1)} 0)`);
  return svg;
}

// How a replay plays: its loop, and its speed when slower than real
function playLine(r) {
  const loop = r.loop_ms / 1000, l = `${loop < 10 ? loop.toFixed(1) : Math.round(loop)} s`;
  return tr(r.rate === 1 ? `Plays in a loop of ${l}.` : `Plays at ${RATE_WORDS[r.rate] ?? `${r.rate} times`} real speed, in a loop of ${l}.`);
}

function machineItem(machine, item, shared) {
  const { replay, name, drawn, trend } = machine;
  const { program, author, licence } = replay.doc;
  const floor = [`${tr('Outputs recorded on QNX in a separate run from Conveyor 1.')} ${playLine(replay)}`];
  if (drawn) floor.push(tr(drawn));
  if (trend) floor.push(tr('The machine stands still. Its lamps show the outputs.'));
  return {
    name: tr(name), kind: item.kind, verdict: shared.verdict, records: shared.records, action: shared.action, machine,
    rows: [
      { category: tr('Program'), result: tr(`"${program}" by ${author}, ${licence} licence`) },
      { category: shared.check_category, result: item.check, status: shared.check_status, date: shared.check_date },
      { category: tr('On this floor'), result: floor.join(' ') },
    ],
  };
}

function outputs(machine, parent) {
  const { replay, trend } = machine;
  const values = el('dl', '', 'mtag-values');
  parent.append(values);
  let previousScan, previousValues, chart, width;
  const plot = trend && el('div');
  if (plot) parent.append(plot);
  // Shorten the time axis on a phone instead of shrinking the chart labels.
  function resize() {
    if (!plot || !plot.clientWidth) return;
    const next = Math.min(560, plot.clientWidth);
    if (next === width) return;
    width = next;
    chart = trendChart(replay, trend, width);
    chart.at(previousScan);
    plot.replaceChildren(chart);
  }
  function update(t) {
    const scan = replay.scanAt(t);
    if (scan === previousScan) return;
    previousScan = scan;
    const rows = machine.values(replay.atScan(scan)), key = JSON.stringify(rows);
    if (key !== previousValues) {
      previousValues = key;
      values.replaceChildren(...rows.flatMap(([label, value]) => [el('dt', tr(label)), el('dd', tr(value, label))]));
    }
    chart?.at(scan);
  }
  return { update, resize };
}

function tagFor(row, pills) {
  const tag = el('span', `${pills[row.status]} ${row.date}`, 'result-tag');
  tag.dataset.status = row.status;
  return tag;
}

function overviewContent(dialog, data, items, choose) {
  const bar = el('header'), heading = el('h2', tr('All machines and stations'));
  heading.id = 'overview-h';
  bar.append(heading, closeButton(dialog));
  const counts = el('div', '', 'counts');
  for (const count of data.counts) {
    if (!items.has(count.item)) continue;
    const figure = button('', 'count');
    figure.dataset.item = count.item;
    const value = el('b');
    for (const part of count.value.split(/(\d+(?:[,.\u00a0\u202f]\d+)*)/)) value.append(/^\d/.test(part) ? el('span', part) : part);
    figure.append(value, el('span', count.label), tagFor(count, data.pills));
    counts.append(figure);
  }
  dialog.append(bar);
  if (data.overview_line) dialog.append(el('p', data.overview_line, 'overview-line'));
  dialog.append(counts);
  const severity = ['finding', 'interim', 'passed', 'checked', 'recorded'];
  for (const group of data.groups) {
    const grid = el('div', '', 'items');
    for (const id of group.items) {
      const item = items.get(id);
      if (!item) continue;
      const tile = button('', 'item');
      tile.dataset.item = id;
      // The tile's tag and its summary come from the same row: the one with the most serious status.
      const status = severity.find(level => item.rows.some(row => row.status === level));
      const row = status ? item.rows.find(r => r.status === status) : item.rows[0];
      tile.append(el('b', item.name));
      // The group heading already says these are other people's programs, so their tiles credit the program instead.
      tile.append(el('span', item.machine ? item.rows[0].result : item.kind, 'kind'));
      tile.append(el('span', row.result, 'summary'));
      if (status) tile.append(tagFor(row, data.pills));
      grid.append(tile);
    }
    if (grid.childElementCount) dialog.append(el('h3', group.title), grid);
  }
  dialog.addEventListener('click', event => {
    const choice = event.target.closest('[data-item]');
    if (choice) { dialog.close(); choose(choice.dataset.item); }
  });
}

function closeButton(dialog) {
  const close = button(tr('Close'), 'control');
  close.addEventListener('click', () => dialog.close());
  return close;
}

function tick() {
  const svg = document.createElementNS(SVG, 'svg'), mark = document.createElementNS(SVG, 'polyline');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('aria-hidden', 'true');
  mark.setAttribute('points', '2,10 8,16 18,4');
  svg.append(mark);
  return svg;
}

function recordContent(dialog, record, repo) {
  const source = repo + record.file;
  const bar = el('div', '', 'file-bar');
  bar.append(el('span', record.file.split('/').at(-1)), link(tr('Open on GitHub'), source, 'control'), closeButton(dialog));
  const sheet = el('article', '', 'paper'), header = el('header');
  const heading = el('h2', record.title);
  heading.id = 'record-h';
  header.append(heading, el('span', record.id));
  const fields = el('dl');
  for (const [label, value] of record.fields) {
    const field = el('div');
    field.append(el('dt', label), el('dd', value));
    fields.append(field);
  }
  const checks = el('ul');
  for (const check of record.checks) {
    const li = el('li');
    li.append(tick(), el('span', check));
    checks.append(li);
  }
  sheet.append(header, fields, el('h3', record.checks_title), checks);
  if (record.timeline) {
    const table = el('table'), title = el('h3', record.timeline_title);
    title.id = 'timeline-h';
    table.setAttribute('aria-labelledby', title.id);
    for (const [time, event] of record.timeline) {
      const row = table.insertRow();
      row.append(el('th', time), el('td', event));
    }
    sheet.append(title, table);
  }
  const findings = el('div', '', 'findings'), from = el('p', tr('Source: '), 'source-file');
  findings.append(...record.findings.map(text => el('p', text)));
  from.append(link(record.file, source));
  sheet.append(el('h3', tr('Findings')), findings, from);
  dialog.replaceChildren(bar, sheet);
}

function actionFor(item, data) {
  if (item.action === 'github') {
    return link(tr('Open the record on GitHub'), data.repo + data.records[item.records[0]].file, 'control primary');
  }
  return location.pathname.endsWith('/floor/')
    ? link(tr('Open the termination demo'), '../#line', 'control primary')
    : link(tr('Open the operator screen'), href('./'), 'control primary');
}

// Project the anchor while the camera moves. Changes to the card's height can
// change the nearest point on its edge even with a stationary camera.
function selectionMarker(root, scene, card) {
  const svg = document.createElementNS(SVG, 'svg');
  const line = document.createElementNS(SVG, 'line'), dot = document.createElementNS(SVG, 'circle');
  svg.id = 'selection-marker';
  svg.setAttribute('aria-hidden', 'true');
  dot.setAttribute('r', 4);
  svg.append(line, dot);
  root.append(svg);
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
  let rect;
  function position() {
    if (card.hidden) return;
    const { x, y, behind } = scene.place(card.dataset.item);
    svg.style.visibility = behind ? 'hidden' : 'visible';
    dot.setAttribute('cx', x); dot.setAttribute('cy', y);
    if (root.dataset.layout === 'tall') return;
    rect ??= card.getBoundingClientRect();
    line.setAttribute('x1', x); line.setAttribute('y1', y);
    line.setAttribute('x2', clamp(x, rect.left, rect.right));
    line.setAttribute('y2', clamp(y, rect.top, rect.bottom));
  }
  function measure() { rect = null; position(); }
  const observer = new ResizeObserver(measure);
  observer.observe(root); observer.observe(card);
  return { position, measure };
}

function styles() {
  return new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('./shopfloor-cards.css', import.meta.url);
    css.onload = resolve;
    css.onerror = reject;
    document.head.append(css);
  });
}

// The French copy has the same structure and keys. Without it, the cards stay in English.
async function cardData() {
  for (const file of french ? ['floor-cards.fr.json', 'floor-cards.json'] : ['floor-cards.json']) {
    const res = await fetch(new URL(`./recordings/${file}`, import.meta.url));
    if (res.ok) return res.json();
  }
  throw new Error('Missing floor card data');
}

export async function createCards({ root, scene, tags, setView, stopTour, time, mark }) {
  const [data] = await Promise.all([
    cardData(),
    styles(),
  ]);
  const items = new Map();
  for (const [id, item] of Object.entries(data.items)) {
    if (!tags.has(id)) continue;
    const machine = scene.machines.find(m => m.program === id);
    items.set(id, machine ? machineItem(machine, item, data.machine_rows) : item);
  }
  function labelled(tag, id, heading) {
    const node = el(tag);
    node.id = id;
    node.setAttribute('aria-labelledby', heading);
    root.append(node);
    return node;
  }
  const card = labelled('aside', 'card', 'card-name');
  const overview = labelled('dialog', 'overview', 'overview-h'), record = labelled('dialog', 'record', 'record-h');
  const all = root.querySelector('[data-overview]');
  card.hidden = true;
  const marker = selectionMarker(root, scene, card);
  const heading = el('h2'), close = button(tr('Close'), 'control'), closer = button('', 'control');
  heading.id = 'card-name'; heading.tabIndex = -1;
  close.id = 'card-close'; closer.id = 'card-view';
  let selected = null, refresh, moving = false, watch = null;
  const word = id => root.ownerDocument.getElementById(id)?.textContent.trim() || '';
  function watchLine() {
    if (!watch) return;
    const text = `${tr('Conveyor 1 now:')} ${[word('status-word'), word('status-line')].filter(Boolean).map(t => /[.!?]$/.test(t) ? t : `${t}.`).join(' ')}`;
    if (watch.textContent !== text) watch.textContent = text;
  }
  new ResizeObserver(() => refresh?.resize()).observe(card);
  const viewLabel = () => { closer.textContent = tr(scene.view === selected ? 'Whole floor' : 'Zoom in'); };
  closer.addEventListener('click', () => setView(scene.view === selected ? 'floor' : selected));
  close.addEventListener('click', () => clear());
  card.addEventListener('click', stopTour);

  function clear(restore = true) {
    if (!selected) return;
    const plate = tags.get(selected);
    selected = refresh = null;
    delete root.dataset.selected;
    delete card.dataset.item;
    card.hidden = true;
    mark(null);
    if (restore) (scene.view === 'floor' && plate.getClientRects().length ? plate : all).focus({ preventScroll: true });
  }

  function select(id) {
    const item = items.get(id);
    if (!item) return;
    if (selected !== id) mark(id);
    selected = id;
    moving = !scene.settled;
    root.dataset.selected = card.dataset.item = id;
    heading.textContent = item.name;
    const header = el('header');
    header.append(el('p', item.kind, 'kind'), heading, close);
    if (item.verdict) header.append(el('p', item.verdict, 'verdict'));
    // Header and actions stay put. Only the body scrolls, so a long card never
    // turns the whole sheet into a scroller over the canvas.
    const body = el('div', '', 'card-body');
    card.replaceChildren(header, body);
    for (const row of item.rows) {
      const result = el('div', '', 'result');
      result.append(el('p', row.category, 'category'), el('p', row.result));
      if (row.status) result.append(tagFor(row, data.pills));
      body.append(result);
    }
    // Conveyor 1 says what to watch, in the operator screen's own words for its state.
    if (id === 'line') { watch = el('p', '', 'watch'); body.prepend(watch); watchLine(); } else watch = null;
    refresh = item.machine && outputs(item.machine, body);
    refresh?.update(time());
    for (const key of item.records || []) {
      const entry = data.records[key], doc = button('', 'document');
      const date = entry.fields.find(([label]) => label === 'Date')[1].split(',')[0];
      doc.dataset.record = key;
      doc.setAttribute('aria-haspopup', 'dialog');
      doc.append(el('b', tr(`${entry.title} record`)), el('span', tr(`Text file, ${date}`)));
      doc.addEventListener('click', () => openRecord(key, doc));
      body.append(doc);
    }
    if (item.pending) {
      const pending = el('p', '', 'document');
      pending.append(el('b', item.pending.title), el('span', item.pending.note));
      body.append(pending);
    }
    const actions = el('div', '', 'actions');
    viewLabel();
    actions.append(actionFor(item, data), closer);
    card.append(actions);
    card.hidden = false;
    refresh?.resize();
    body.scrollTop = 0;
    heading.focus({ preventScroll: true });
    marker.measure();
  }

  function openOverview() {
    if (!overview.childElementCount) overviewContent(overview, data, items, select);
    all.focus({ preventScroll: true });
    overview.showModal();
    overview.scrollTop = 0;
  }
  function openRecord(id, opener) {
    if (!Object.hasOwn(data.records, id)) return;
    recordContent(record, data.records[id], data.repo);
    record.dataset.record = id;
    // Native dialog close restores the focused invoker, including on Escape.
    const row = opener || [...card.querySelectorAll('[data-record]')].find(doc => doc.dataset.record === id);
    (row || all).focus({ preventScroll: true });
    record.showModal();
    record.scrollTop = 0;
  }
  return {
    select, clear, openOverview, openRecord,
    get modal() { return overview.open || record.open; },
    viewChanged() { viewLabel(); moving = true; },
    update(t) {
      if (!selected) return;
      refresh?.update(t);
      watchLine();
      if (moving) { marker.position(); moving = !scene.settled; }
    },
  };
}

