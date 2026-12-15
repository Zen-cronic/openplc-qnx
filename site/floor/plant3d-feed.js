// 3D plant view: where the state documents come from, and which one the picture shows now.
//
// The picture is played on the controller's own clock (t_ms), LAG_MS behind the newest document. At any moment it
// shows the newest document that has been reached, and positions move toward the next one that has already arrived.
// It never shows a moment the controller has not reported: with no newer document, everything stays where it is.

// Recordings are found from this file, so the page itself can sit at another address (the site's /fr/floor/)
const LAG_MS = 90;        // a little over one update interval (50 ms), so the next document is usually here already
const SPAN_MS = 60;       // the server looks for changes every 50 ms, so a change is never older than about this
const CLOCK_WINDOW = 40;  // arrivals used to match the controller's clock to this computer's

// Holds the documents that arrived and answers "what does time t look like?"
class Timeline {
  constructor() { this.clear(); }
  clear() { this.cur = null; this.next = []; this.t = null; }
  get newest() { return this.next.at(-1) || this.cur; }
  push(doc) {
    if (this.newest && doc.t_ms < this.newest.t_ms) this.clear();   // the controller restarted, or a replay began again
    if (this.cur) this.next.push(doc); else { this.cur = doc; this.t = doc.t_ms; }
  }
  // Move to time t, but never past the newest document and never backwards
  seek(t) {
    if (!this.cur) return;
    this.t = Math.max(this.t, Math.min(t, this.newest.t_ms));
    while (this.next.length && this.next[0].t_ms <= this.t) this.cur = this.next.shift();
  }
  // The document in force, the one after it, and how far positions have moved toward that one (0 to 1)
  view() {
    const a = this.cur, b = this.next[0];
    if (!b) return { doc: a, to: a, f: 0 };
    const span = Math.min(SPAN_MS, b.t_ms - a.t_ms) || 1;
    return { doc: a, to: b, f: Math.max(0, 1 - (b.t_ms - this.t) / span) };
  }
}

// Documents that arrive as they happen: the controller's event stream, or the scripted run in mock.js
function liveFeed(staleAfterS) {
  const line = new Timeline(), arrivals = [];
  let last = -Infinity, count = 0;
  return {
    receive(doc) {
      const now = performance.now();
      if (line.newest && doc.t_ms < line.newest.t_ms) arrivals.length = 0;
      line.push(doc); last = now; count += 1;
      arrivals.push(doc.t_ms - now); if (arrivals.length > CLOCK_WINDOW) arrivals.shift();
    },
    reset() { line.clear(); arrivals.length = 0; },
    advance() { if (arrivals.length) line.seek(performance.now() + Math.max(...arrivals) - LAG_MS); },
    get view() { return line.cur ? line.view() : null; },
    get link() { return !line.cur ? 'connecting' : (performance.now() - last) / 1000 > staleAfterS ? 'stale' : 'live'; },
    get count() { return count; },
  };
}

// A recording of the event stream, played on its own timestamps
function recordedFeed(docs, { from = 0, paused = false, rate = 1, loop = true }) {
  const line = new Timeline(), t0 = docs[0].t_ms;
  let t;
  const rewind = at => { line.clear(); t = t0 + at; docs.forEach(d => line.push(d)); line.seek(t); };
  rewind(from);
  return {
    advance(dt) { if (paused) return; t += dt * rate; if (loop && t > docs.at(-1).t_ms + 2000) rewind(0); else line.seek(t); },
    get view() { return line.view(); },
    get link() { return 'live'; },
    get count() { return docs.length - line.next.length; },
    get time() { return (t - t0) / 1000; },
    get length() { return (docs.at(-1).t_ms - t0) / 1000; },
  };
}

// Picks the source from the page address. onConfig gets the line geometry before the first document is used.
export async function openFeed(q, { onConfig, film }) {
  const local = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname);
  if (q.has('replay')) {
    const name = q.get('replay').replace(/[^\w-]/g, '');
    const res = await fetch(new URL(`recordings/${name}.json`, import.meta.url));
    if (!res.ok) throw new Error(`no recording called ${name}`);
    const rec = await res.json();
    onConfig(rec.config);
    const feed = recordedFeed(rec.events, { from: Number(q.get('t') || 0) * 1000, paused: q.get('pause') === '1', rate: Number(q.get('rate') || 1), loop: !film });
    return Object.assign(feed, { recordedAt: rec.recorded_at });
  }
  const feed = liveFeed(window.HMI_CONFIG.staleAfterS);
  if (q.get('mock') === '1' || q.has('example') || (local && q.get('live') !== '1')) {
    if (q.get('plant')) onConfig({ plant: q.get('plant') });
    window.HmiMock.start(doc => doc ? feed.receive(doc) : feed.reset());
    return feed;
  }
  try { onConfig(await (await fetch('/api/config', { cache: 'no-store' })).json()); } catch { /* keep config.js */ }
  const stream = () => {
    const es = new EventSource('/api/events');
    es.addEventListener('state', e => { try { feed.receive(JSON.parse(e.data)); } catch { /* wait for the next one */ } });
    es.onerror = () => { if (es.readyState === EventSource.CLOSED) setTimeout(stream, 1000); };
  };
  stream();
  return feed;
}
