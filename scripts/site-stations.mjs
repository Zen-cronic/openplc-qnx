// Publish the same four records as the station boards, before the landing page loads.
import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const stations = JSON.parse(read('../hmi/recordings/stations.json'));
const { repo } = JSON.parse(read('../hmi/recordings/floor-cards.json'));
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function station(id) {
  const { name, lines, status, at, values, source } = stations[id];
  const parts = [`<h3 class="m-name">${escape(name)}</h3>`, ...lines.map(line => `<p>${escape(line)}</p>`)];
  if (values) {
    const pairs = values.map(([label, value]) => `<dt>${escape(label)}</dt><dd>${escape(value)}</dd>`);
    parts.push(`<p class="station-at">${escape(status)}. ${escape(at)}:</p>`, `<dl class="station-values">${pairs.join('')}</dl>`);
  }
  const paths = id === 'soak' ? [] : source.match(/docs\/evidence\/[\w-]+\.txt/g) || [];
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
