// Publish the four station records on the landing page, before it loads. Each station leads with one figure drawn
// from its numbers in hmi/recordings/stations.json ('site' block, plus the soak's 'status', 'at' and 'values'),
// with one short sentence. The full text stays in the evidence files behind each station's buttons.
// It writes the English page and the French one (site/fr/index.html, made by scripts/site-fr.mjs).
import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const stations = JSON.parse(read('../hmi/recordings/stations.json'));
const { repo } = JSON.parse(read('../hmi/recordings/floor-cards.json'));
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const pct = (part, whole) => `${(100 * part / whole).toFixed(2)}%`;
let FR = false;   // the page being written
const thousands = n => (FR ? String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0') : n.toLocaleString('en-US'));

// French for the texts in stations.json. A changed English text stops the script until its French is here.
const FRENCH = {
  'Operator screen over Modbus': 'Écran opérateur par Modbus',
  'Modbus reads in 12 s, one every 20 ms, none unanswered': 'lectures Modbus en 12 s, une toutes les 20 ms, toutes avec réponse',
  "Upstream's Modbus tests on QNX": 'Tests Modbus d’OpenPLC sous QNX',
  "The 4 failures fail the same way on upstream's own development branch.": 'Les 4 échecs se produisent de la même façon dans la branche de développement d’OpenPLC.',
  'Process permissions': 'Permissions des processus',
  '13 of 13': '13 sur 13',
  'privilege checks behave as expected': 'vérifications de privilèges conformes',
  'The OpenPLC runtime runs as the user plc, not root.': 'Le runtime OpenPLC s’exécute sous l’utilisateur plc, pas root.',
  'Kernel trace of one termination': 'Trace du noyau d’un arrêt forcé',
  'Runtime terminated': 'Arrêt forcé du runtime',
  'Outputs safe': 'Sorties à l’état sûr',
  'Supervisor wakes': 'Réveil du superviseur',
  'about 2 ms': 'environ 2 ms',
  "The kernel closes the terminated runtime's connection, so the outputs go safe.": 'Le noyau ferme la connexion du runtime arrêté, et les sorties passent à l’état sûr.',
  "I/O messages in two traced runs, all served at the runtime's own priority, 98": 'messages d’E/S en deux essais tracés, tous traités à la priorité du runtime, 98',
  'Stop test board': 'Tableau du test d’arrêt',
  '423 of 423': '423 sur 423',
  'Terminations passed': 'Arrêts forcés réussis',
  'One square per termination': 'Un carré par arrêt forcé',
  'Every 5 minutes for 35.9 hours, the test terminated the OpenPLC runtime, with both CPUs of the QNX virtual machine busy.': 'Toutes les 5 minutes pendant 35,9 heures, le test a forcé l’arrêt du runtime OpenPLC, avec les deux processeurs de la machine virtuelle QNX occupés.',
  'Belt stopped until Start': 'Convoyeur arrêté jusqu’à Marche',
  'Runs again after Start': 'Reprise quand on appuie sur Marche',
  'Ran': 'Période',
  'Sat 12 Dec, 9:36 pm EST to Mon 14 Dec, 9:30 am EST': 'Du sam. 12 déc., 21 h 36 HNE, au lun. 14 déc., 9 h 30 HNE',
  'Outputs safe in': 'Sorties à l’état sûr en',
  '0.096 to 0.762 ms, median 0.138 ms': '0,096 à 0,762 ms, médiane de 0,138 ms',
  'Scans, one every 10 ms': 'Cycles, un toutes les 10 ms',
  '12,799,006': '12 799 006',
  'Late scans': 'Cycles en retard',
  'A late scan comes more than 15 ms after the one before. 223 of the 233 came from about 11:08 pm Sat to 12:50 am Sun EST, during heavy work on the host laptop. Cause not confirmed.': 'Un cycle en retard arrive plus de 15 ms après le précédent. Sur les 233, 223 sont survenus entre environ 23 h 08 samedi et 0 h 50 dimanche (HNE), pendant de gros travaux sur le portable hôte. Cause non confirmée.',
};
const typo = s => s.replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0').replace(/(\d) (?=(?:ms|s|h|minutes)(?!\p{L}))/gu, '$1\u00a0').replace(/(\d\u00a0h) (?=\d)/g, '$1\u00a0');
const t = text => {
  if (!FR || /^\d+$/.test(text)) return text;
  if (!(text in FRENCH)) throw new Error(`No French for: ${text}`);
  return typo(FRENCH[text]);
};

const big = (value, label) => `<p class="st-big"><b>${escape(t(value))}</b> <span>${escape(FR ? t(label).replace(/^./, c => c.toLowerCase()) : label)}</span></p>`;
const line = text => `<p class="st-line">${escape(t(text))}</p>`;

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
    `<div class="st-fig"><p class="st-k">${escape(t(tests.label))} <b>${FR ? `${tests.pass} réussis sur ${tests.of}` : `${tests.pass} of ${tests.of} pass`}</b></p>${cells(tests.pass, tests.of, FR ? `${tests.pass} réussis sur ${tests.of}, ${fails} échecs` : `${tests.pass} of ${tests.of} pass, ${fails} fail`)}</div>`,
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
    `<figure class="st-fig st-scale" aria-label="${FR ? `Priorités de fil d’exécution de 1 à ${no}. Le runtime peut utiliser ${allowed.join(', ')}. La priorité ${no} est refusée.` : `Thread priorities 1 to ${no}. The runtime may use ${allowed.join(', ')}. Priority ${no} is refused.`}">`
      + `<p class="st-k">${FR ? 'Priorités que le runtime peut utiliser, de 1 à' : 'Thread priorities the runtime may use, 1 to'} ${no - 1}</p>`
      + `<span class="st-ticks" aria-hidden="true">${above}</span>`
      + `<span class="st-track"><span class="st-band" style="width:${at(no - 1)}"></span>${dots}<i class="st-dot st-x" style="left:100%"></i></span>`
      + `<span class="st-ticks" aria-hidden="true"><span class="st-end">${FR ? `Priorité ${no} refusée` : `Priority ${no} refused`}</span></span></figure>`,
    line(site.line),
  ];
}

// One termination on a time line in microseconds, with the gap between outputs safe and the supervisor waking
function trace({ site, events, unit }) {
  const [t0, safe, wake] = site.marks.map(t => events.find(([at]) => at === t));
  const sx = pct(safe[0], wake[0]);
  return [
    `<figure class="st-fig st-time" aria-label="${escape([t0, safe, wake].map(([at, what]) => `${t(what)} ${FR ? 'à' : 'at'} ${thousands(at)} ${unit}.`).join(' '))}">`
      + `<span class="st-row" aria-hidden="true"><span>${escape(t(t0[1]))} <b>${t0[0]} ${unit}</b></span><span class="st-end">${escape(t(wake[1]))} <b>${thousands(wake[0])} ${unit}</b></span></span>`
      + `<span class="st-track"><i class="st-dot st-stop" style="left:0"></i><i class="st-dot st-stop" style="left:${sx}"></i><i class="st-dot st-ink" style="left:100%"></i></span>`
      + `<span class="st-gap" style="margin-left:${sx}" aria-hidden="true"><span>${escape(t(site.gap))}</span></span>`
      + `<span class="st-row" aria-hidden="true"><span style="padding-left:${sx}">${escape(t(safe[1]))} <b>${safe[0]} ${unit}</b></span></span></figure>`,
    line(site.line),
    big(site.big, site.big_label),
  ];
}

// The soak: how many terminations passed, as a big number and a board of one square per termination, and one line.
// The pass rule, the run's dates and timings, and the late scans sit behind one disclosure.
function soak({ site, values }) {
  const [[passLabel, passValue]] = values;
  const [pass, of] = passValue.split(' of ').map(Number);
  if (of % site.cols) throw new Error(`soak: ${of} squares do not fill rows of ${site.cols}`);
  const late = site.rows.find(([label]) => label === 'Late scans')[1];
  const squares = Array.from({ length: of }, (_, i) => i < pass ? '<i data-on></i>' : '<i></i>').join('');
  const checks = site.checks.map(c => `<li>${escape(t(c))}</li>`).join('');
  const rows = site.rows.map(([label, value]) => `<div><dt>${escape(t(label))}</dt><dd>${escape(t(value)).replace(/ (am|pm)\b/g, '&nbsp;$1')}</dd></div>`).join('');
  return [
    big(passValue, FR ? passLabel : passLabel.toLowerCase()),
    `<div class="st-fig"><p class="st-k">${escape(t(site.key))}</p>`
      + `<span class="st-board" role="img" aria-label="${escape(FR ? `${pass} arrêts forcés réussis sur ${of}, un carré chacun` : `${pass} of ${of} terminations passed, one square each`)}" style="--cols:${site.cols}">${squares}</span></div>`,
    line(site.line),
    `<details class="st-more"><summary>${escape(FR ? `Détails et ${late} cycles en retard` : `Details and ${late} late scans`)}</summary>`
      + `<p class="st-k">${FR ? 'Un arrêt réussi remplit les trois conditions' : 'A pass needs all three'}</p><ol class="st-checks">${checks}</ol>`
      + `<dl class="st-rows">${rows}</dl>`
      + `<p class="st-note">${escape(t(site.late))}</p></details>`,
  ];
}

const draw = { modbus, access, trace, soak };

function station(id) {
  const record = stations[id];
  const parts = [`<h3 class="m-name">${escape(t(record.name))}</h3>`, ...draw[id](record)];
  const paths = record.source.match(/docs\/evidence\/[\w-]+\.txt/g) || [];
  if (paths.length) {
    const links = paths.map((path, i) =>
      `<a class="btn btn-line btn-s" href="${escape(repo + path)}">${FR ? (i ? 'Lire le relevé de la politique de sécurité' : 'Lire le relevé') : i ? 'Read the security policy record' : 'Read the record'}</a>`);
    parts.push(`<div class="station-records">${links.join('')}</div>`);
  }
  return `        <li class="m" data-station="${id}">\n          ${parts.join('\n          ')}\n        </li>`;
}

for (const [file, french] of [['../site/index.html', false], ['../site/fr/index.html', true]]) {
  FR = french;
  const index = new URL(file, import.meta.url);
  const html = readFileSync(index, 'utf8');
  const start = '<!-- stations:start -->', end = '<!-- stations:end -->';
  const from = html.indexOf(start), to = html.indexOf(end);
  if (from < 0 || to < from || from !== html.lastIndexOf(start) || to !== html.lastIndexOf(end)) {
    throw new Error(`Expected one pair of station markers in ${file.slice(3)}`);
  }
  const list = ['modbus', 'access', 'trace', 'soak'].map(station).join('\n');
  writeFileSync(index, html.slice(0, from + start.length) + '\n' + list + '\n        ' + html.slice(to));
}
