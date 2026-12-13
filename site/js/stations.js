// Loaded after the page. Use the floor's recording, including the paths given in each source.
import { loadStations } from '../floor/shopfloor-replay.js';

const repo = 'https://github.com/Zen-cronic/openplc-qnx/blob/main/';
const element = (tag, textContent, className = '') => Object.assign(document.createElement(tag), { textContent, className });

export async function showStations() {
  const records = await loadStations(), list = document.getElementById('stations');
  const items = Object.entries(records).map(([id, record]) => {
    const item = element('li', '', 'm');
    item.dataset.station = id;
    item.append(element('h3', record.name, 'm-name'), ...record.lines.map(line => element('p', line)));
    // The soak board's numbers, with the time they were written down
    if (record.values) {
      const values = element('dl', '', 'station-values');
      for (const [label, value] of record.values) values.append(element('dt', label), element('dd', value));
      item.append(element('p', `${record.status}. ${record.at}:`, 'station-at'), values);
    }
    const paths = id === 'soak' ? [] : record.source.match(/docs\/evidence\/[\w-]+\.txt/g) || [];
    if (paths.length) {
      const links = element('div', '', 'station-records');
      for (const [i, path] of paths.entries()) {
        const link = element('a', i ? 'Read the security policy record' : 'Read the record', 'btn btn-line btn-s');
        link.href = repo + path;
        links.append(link);
      }
      item.append(links);
    }
    return item;
  });
  list.replaceChildren(...items);
  list.closest('.stations').hidden = false;
}
