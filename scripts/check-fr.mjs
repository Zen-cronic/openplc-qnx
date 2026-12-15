// Check the French docs against the English ones, line by line: the same figures, F-numbers, code and links that resolve.
//   node scripts/check-fr.mjs
// French writes 0,151 for 0.151, 12 799 006 for 12,799,006 and 21 h 36 for 9:36 pm, so both sides are put in one form
// first. scripts/check-facts.sh runs this. Exit status 1 on any miss.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

process.chdir(join(import.meta.dirname, '..'));
const PAIRS = [['README.md', 'README.fr.md'], ['FACTS.md', 'FACTS.fr.md'],
  ...['how-it-works', 'integrator-datasheet', 'raspberry-pi', 'run', 'third-party-programs'].map(n => [`docs/${n}.md`, `docs/fr/${n}.md`])];
const lines = file => readFileSync(file, 'utf8').split('\n').slice(1).filter(l => l.trim());
const clock = (h, m) => ` T${+h}h${m} `;
const common = s => s.replace(/```[^]*?```/g, '').replace(/`[^`]*`/g, '').replace(/\]\([^)]*\)/g, ']').replace(/<!--[^]*?-->/g, '').replace(/https?:\S+/g, '');
const english = s => common(s)
  .replace(/(\d{1,2}):(\d\d)( (?:to|and) )(\d{1,2}):(\d\d) (am|pm)/g, (_, a, b, w, c, d, x) => `${a}:${b} ${x}${w}${c}:${d} ${x}`)
  .replace(/(\d{1,2}):(\d\d) (am|pm)/g, (_, h, m, x) => clock(h % 12 + (x === 'pm' ? 12 : 0), m))
  .replace(/\b(\d{1,2}):(\d\d)(?::(\d\d))?\b/g, (_, h, m, s2) => clock(h, m) + (s2 ?? '')).replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
const french = s => common(s)
  .replace(/\b(\d{1,2}):(\d\d):(\d\d)\b/g, (_, h, m, s2) => clock(h, m) + s2)
  .replace(/(\d{1,2})[   ]h[   ](\d\d)(?:[   ]min[   ](\d\d)[   ]s)?/g, (_, h, m, s2) => clock(h, m) + (s2 ?? ''))
  .replace(/(\d)[  ](?=\d{3}(?!\d))/g, '$1').replace(/(\d),(?=\d)/g, '$1.');
const figures = s => (s.match(/T\d+h\d\d|[A-Z]?\d+(?:\.\d+)*[a-z]?\b/g) ?? []).map(x => x.replace(/(\d)(?:e|er|re|st|nd|rd|th)$/, '$1')).sort();
const code = s => (s.match(/`[^`]+`/g) ?? []).sort();

let bad = 0, n = 0;
const miss = (where, what) => { bad++; console.log(`FR    ${where}: ${what}`); };
const minus = (a, b) => { const r = [...b]; return a.filter(x => { const i = r.indexOf(x); if (i < 0) return true; r.splice(i, 1); return false; }); };
const slug = h => h.toLowerCase().replace(/[`*]/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
const anchors = file => new Set(lines(file).concat(readFileSync(file, 'utf8').split('\n')[0]).filter(l => /^#+ /.test(l)).map(l => slug(l.replace(/^#+ /, ''))));
for (const [en, fr] of PAIRS) {
  const a = lines(en), b = lines(fr);
  if (a.length !== b.length) miss(fr, `${b.length} lines of text, ${a.length} in ${en}`);
  let off = false;   // with a line missing, only the first place the two differ says anything
  a.forEach((line, i) => {
    if (b[i] == null || off) return;
    n++;
    const x = figures(english(line)), y = figures(french(b[i])), gone = minus(x, y), added = minus(y, x);
    if (gone.length || added.length) miss(`${fr}, "${b[i].slice(0, 40)}"`, `missing ${gone.join(' ') || 'none'}, extra ${added.join(' ') || 'none'}`);
    if (gone.length || added.length) off = a.length !== b.length;
    const lost = minus(code(line), code(b[i]));
    if (lost.length) miss(`${fr}, "${b[i].slice(0, 40)}"`, `code changed: ${lost.join(' ')}`);
  });
  for (const [, to] of readFileSync(fr, 'utf8').matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^https?:|^mailto:/.test(to)) continue;
    const [path, hash] = to.split('#'), file = path ? join(dirname(fr), path) : fr;
    if (!existsSync(file)) miss(fr, `no file for ${to}`);
    else if (hash && file.endsWith('.md') && !anchors(file).has(decodeURIComponent(hash))) miss(fr, `no heading for ${to}`);
  }
}
console.log(bad ? `french: ${bad} differences` : `french: ${n} lines in ${PAIRS.length} documents, same figures and code, every link resolves`);
process.exit(bad ? 1 : 0);
