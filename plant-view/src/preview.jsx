// The standalone preview on the Vite dev server. ?still=1 starts paused, ?from=<s> starts the recording later.
// ?frame=hero&shift=0.17 draws the landing page's resting view, ?headline=0, ?status=0 and ?note=0 hide those parts.
import { mount } from './mount.jsx';
const q = new URLSearchParams(location.search);
const off = k => (q.get(k) === '0' ? false : undefined);
mount(document.getElementById('plant'), {
  base: '/recordings/', still: q.get('still') === '1', from: q.has('from') ? Number(q.get('from')) : undefined, lineHref: '#line',
  headline: off('headline'), status: off('status'), note: off('note'), frame: q.get('frame') ?? undefined, shift: Number(q.get('shift') || 0),
  film: q.get('film') === '1',
  onReady: () => { document.documentElement.dataset.plant = 'ready'; },
}).then(api => { window.plant = api; });
