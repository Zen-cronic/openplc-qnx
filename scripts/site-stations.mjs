// Publish the four station records on the landing page, before it loads. Each station leads with one figure drawn
// from its numbers in hmi/recordings/stations.json ('site' block, plus the soak's 'status', 'at' and 'values'),
// with one short sentence. The full text stays in the evidence files behind each station's buttons.
import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const stations = JSON.parse(read('../hmi/recordings/stations.json'));
const { repo } = JSON.parse(read('../hmi/recordings/floor-cards.json'));
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const pct = (part, whole) => `${(100 * part / whole).toFixed(2)}%`;
const thousands = n => n.toLocaleString('en-US');

const big = (value, label) => `<p class="st-big"><b>${escape(value)}</b> <span>${escape(label)}</span></p>`;
const line = text => `<p class="st-line">${escape(text)}</p>`;

// A row of cells, one per test or termination: filled when it passed, outlined when it did not
function cells(pass, of, label) {
  const row = Array.from({ length: of }, (_, i) => i < pass ? '<i data-on></i>' : '<i></i>').join('');
  return `<div class="st-cells" role="img" aria-label="${escape(label)}"><span class="st-cells-row${of > 100 ? ' st-dense' : ''}" style="--n:${of}">${row}</span></div>`;
}

function modbus({ site }) {
  const { tests } = site;
  const fails = tests.of - tests.pass;
  return [
    big(site.big, site.big_label),
    `<div class="st-fig"><p class="st-k">${escape(tests.label)} <b>${tests.pass} of ${tests.of} pass</b></p>${cells(tests.pass, tests.of, `${tests.pass} of ${tests.of} pass, ${fails} fail`)}</div>`,
    line(site.line),
  ];
}

// Thread priorities 1 to 100 on one scale: the ones the runtime may use, and the one it is refused
function access({ site }) {
  const { allowed, refused: no } = site.priorities;
  const at = p => pct(p - 1, no - 1);
  const dots = allowed.map(p => `<i class="st-tick" style="left:${at(p)}"></i>`).join('');
  const low = allowed.filter(p => p < 90), high = allowed.filter(p => p >= 90);
  const above = low.map(p => `<span class="st-mid" style="left:${at(p)}">${p}</span>`).join('') + `<span class="st-end st-high">${high.join(', ')}</span>`;
  return [
    big(site.big, site.big_label),
    `<figure class="st-fig st-scale" aria-label="Thread priorities 1 to ${no}. The runtime may use ${allowed.join(', ')}. Priority ${no} is refused.">`
      + `<p class="st-k">Thread priorities the runtime may use, 1 to ${no - 1}</p>`
      + `<span class="st-ticks" aria-hidden="true">${above}</span>`
      + `<span class="st-track"><span class="st-band" style="width:${at(no - 1)}"></span>${dots}<i class="st-dot st-x" style="left:100%"></i></span>`
      + `<span class="st-ticks" aria-hidden="true"><span class="st-end">Priority ${no} refused</span></span></figure>`,
    line(site.line),
  ];
}

// One termination on a time line in microseconds, with the gap between outputs safe and the supervisor waking
function trace({ site, events, unit }) {
  const [t0, safe, wake] = site.marks.map(t => events.find(([at]) => at === t));
  const sx = pct(safe[0], wake[0]);
  return [
    `<figure class="st-fig st-time" aria-label="${escape(`${t0[1]} at ${t0[0]} ${unit}. ${safe[1]} at ${safe[0]} ${unit}. ${wake[1]} at ${thousands(wake[0])} ${unit}.`)}">`
      + `<span class="st-row" aria-hidden="true"><span>${escape(t0[1])} <b>${t0[0]} ${unit}</b></span><span class="st-end">${escape(wake[1])} <b>${thousands(wake[0])} ${unit}</b></span></span>`
      + `<span class="st-track"><i class="st-dot st-stop" style="left:0"></i><i class="st-dot st-stop" style="left:${sx}"></i><i class="st-dot st-ink" style="left:100%"></i></span>`
      + `<span class="st-gap" style="margin-left:${sx}" aria-hidden="true"><span>${escape(site.gap)}</span></span>`
      + `<span class="st-row" aria-hidden="true"><span style="padding-left:${sx}">${escape(safe[1])} <b>${safe[0]} ${unit}</b></span></span></figure>`,
    line(site.line),
    big(site.big, site.big_label),
  ];
}

// The soak: how many terminations passed, what a pass checks, and where the run was when its numbers were copied
function soak({ site, status, at, values }) {
  const [[passLabel, passValue], ...rest] = values;
  const [pass, of] = passValue.split(' of ').map(n => Number(n.replaceAll(',', '')));
  const t = key => Date.parse(site[key]);
  const done = pct(t('copied') - t('start'), t('end') - t('start'));
  const lamps = site.checks.map(c => `<span class="coil" data-on><i></i>${escape(c)}</span>`).join('');
  const pairs = rest.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('');
  return [
    big(passValue, passLabel.toLowerCase()),
    cells(pass, of, `${pass} of ${of} terminations passed`),
    line(site.line),
    `<div class="st-fig"><p class="st-k">A pass needs all three</p><span class="coils st-lamps">${lamps}</span></div>`,
    `<figure class="st-fig st-run" aria-label="${escape(`${site.start_label}. ${status}. ${at}.`)}">`
      + `<span class="st-row" aria-hidden="true"><span>${escape(site.start_label)}</span><span class="st-end">${escape(status)}</span></span>`
      + `<span class="st-track"><span class="st-band" style="width:${done}"></span><i class="st-dot" style="left:${done}"></i></span>`
      + `<span class="st-row" aria-hidden="true"><span class="station-at" style="padding-left:${done}">${escape(at)}</span></span></figure>`,
    `<dl class="station-values">${pairs}</dl>`,
    `<p class="st-note">${escape(site.late)}</p>`,
  ];
}

const draw = { modbus, access, trace, soak };

function station(id) {
  const record = stations[id];
  const parts = [`<h3 class="m-name">${escape(record.name)}</h3>`, ...draw[id](record)];
  const paths = id === 'soak' ? [] : record.source.match(/docs\/evidence\/[\w-]+\.txt/g) || [];
  if (paths.length) {
    const links = paths.map((path, i) =>
      `<a class="btn btn-line btn-s" href="${escape(repo + path)}">${i ? 'Read the security policy record' : 'Read the record'}</a>`);
    parts.push(`<div class="station-records">${links.join('')}</div>`);
  }
  return `        <li class="m" data-station="${id}">\n          ${parts.join('\n          ')}\n        </li>`;
}

const index = new URL('../site/index.html', import.meta.url);
const html = readFileSync(index, 'utf8');
const start = '<!-- stations:start -->', end = '<!-- stations:end -->';
const from = html.indexOf(start), to = html.indexOf(end);
if (from < 0 || to < from || from !== html.lastIndexOf(start) || to !== html.lastIndexOf(end)) {
  throw new Error('Expected one pair of station markers in site/index.html');
}
const list = ['modbus', 'access', 'trace', 'soak'].map(station).join('\n');
writeFileSync(index, html.slice(0, from + start.length) + '\n' + list + '\n        ' + html.slice(to));
