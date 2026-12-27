// Unit test for sw.js fetch strategy (mocked Service Worker globals). Run: node test_sw.js
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/sw.js', 'utf8');

let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; } else { fail++; console.log('FAIL', msg); } }

// 2026-12-12 12:00 Bangkok (UTC+7)
const NOON_BKK = Date.UTC(2026, 11, 12, 5, 0, 0);

// buckets: cache name -> Map(url -> body); shared across env instances to model a worker restart
function makeEnv(origin, scopePath, { online = true, now = NOON_BKK, buckets } = {}) {
  buckets = buckets || new Map([['mana-dining-v7', new Map()], ['mana-dining-v8', new Map()]]);
  const fetchLog = [];
  const listeners = {};
  const env = { online, now, fetchLog, buckets, listeners, addAllCalls: 0 };
  const hrefOf = req => typeof req === 'string' ? new URL(req, origin + scopePath + 'sw.js').href : req.url;
  function bucket(name) {
    if (!buckets.has(name)) buckets.set(name, new Map());
    const b = buckets.get(name);
    return {
      addAll: async urls => {
        env.addAllCalls++;
        if (!env.online) throw new TypeError('offline');
        urls.forEach(u => b.set(hrefOf(u), 'core:' + u));
      },
      put: async (req, res) => b.set(req.url, res.body),
      match: async (req, opts) => {
        const href = hrefOf(req);
        const key = opts && opts.ignoreSearch ? href.split('?')[0] : href;
        return b.has(key) ? { body: b.get(key), status: 200, fromCache: true } : undefined;
      },
    };
  }
  const caches = {
    open: async name => bucket(name),
    has: async name => buckets.has(name),
    keys: async () => [...buckets.keys()],
    delete: async name => buckets.delete(name),
    match: async () => { throw new Error('sw.js must read only today\'s cache'); },
  };
  env.today = () => [...buckets.keys()].find(k => k.startsWith('mana-dining-v10-'));
  env.put = (href, body) => buckets.get(env.today()).set(href, body);
  class FakeDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(env.now); }
    static now() { return env.now; }
  }
  const fetch = async (req, init) => {
    fetchLog.push({ url: req.url, init });
    if (!env.online) throw new TypeError('offline');
    const body = 'net:' + req.url;
    return { status: 200, type: 'basic', body, clone() { return { body }; } };
  };
  const self = {
    location: { href: origin + scopePath + 'sw.js', origin },
    registration: { scope: origin + scopePath },
    addEventListener: (t, fn) => { listeners[t] = fn; },
    skipWaiting: () => {}, clients: { claim: () => {} },
  };
  vm.runInNewContext(src, { self, caches, fetch, URL, Promise, console, Date: FakeDate });
  env.install = async () => { let p; listeners.install({ waitUntil: x => { p = x; } }); await p; };
  env.activate = async () => { let p; listeners.activate({ waitUntil: x => { p = x; } }); await p; };
  env.dispatch = async (url, mode = 'cors', method = 'GET') => {
    let responded = null; const waits = [];
    listeners.fetch({
      request: { url, mode, method },
      respondWith: p => { responded = p; },
      waitUntil: p => waits.push(p),
    });
    const res = responded ? await responded : 'passthrough';
    await Promise.all(waits); await new Promise(r => setTimeout(r, 0));
    return res;
  };
  return env;
}

(async () => {
  for (const [label, origin, scope] of [
    ['GitHub Pages', 'https://khatawutt.github.io', '/in-room-express-grab-go/'],
    ['Vercel', 'https://example.vercel.app', '/'],
  ]) {
    const base = origin + scope;
    const env = makeEnv(origin, scope);
    await env.install(); await env.activate();
    ok(JSON.stringify([...env.buckets.keys()]) === '["mana-dining-v10-2026-12-12"]', `${label}: install keeps only today's cache (old versions deleted)`);

    // JS: must hit network with cache:'no-cache' even though a cached copy exists
    env.fetchLog.length = 0;
    let r = await env.dispatch(base + 'js/config.js');
    ok(r.body === 'net:' + base + 'js/config.js', `${label}: js served from network`);
    ok(env.fetchLog[0] && env.fetchLog[0].init && env.fetchLog[0].init.cache === 'no-cache', `${label}: js revalidated (no-cache)`);

    // CSS same
    r = await env.dispatch(base + 'css/styles.css');
    ok(r.body.startsWith('net:'), `${label}: css from network`);

    // Navigation: fetched without RequestInit (would throw in browsers)
    env.fetchLog.length = 0;
    r = await env.dispatch(base + '?room=TEST', 'navigate');
    ok(r.body.startsWith('net:') && env.fetchLog[0].init === undefined, `${label}: navigation fetched without init`);

    // Image: first load from network, then cached copy returned instantly + refreshed
    env.fetchLog.length = 0;
    r = await env.dispatch(base + 'images/M001.jpg');
    ok(r.body === 'net:' + base + 'images/M001.jpg', `${label}: image first load from network`);
    env.fetchLog.length = 0;
    env.put(base + 'images/M001.jpg', 'cached-img');
    r = await env.dispatch(base + 'images/M001.jpg');
    ok(r.body === 'cached-img' && r.fromCache, `${label}: image served from cache`);
    ok(env.fetchLog.length === 1, `${label}: image refreshed in background`);

    // Offline: js falls back to cache, navigation falls back to index.html
    env.online = false;
    r = await env.dispatch(base + 'js/app.js');
    ok(r && r.body === 'core:./js/app.js', `${label}: offline js from cache`);
    r = await env.dispatch(base + '?room=TEST&lang=th', 'navigate');
    ok(r && r.fromCache, `${label}: offline navigation from cache`);
    r = await env.dispatch(base + 'js/missing.js');
    ok(r === undefined, `${label}: offline unknown js gives no fake html`);
    env.online = true;

    // Never intercepted: Apps Script, Sheets CSV, other origins, POST
    ok(await env.dispatch('https://script.google.com/macros/s/X/exec?action=getOrders') === 'passthrough', `${label}: Apps Script not intercepted`);
    ok(await env.dispatch('https://docs.google.com/spreadsheets/d/X/export?format=csv') === 'passthrough', `${label}: Sheets CSV not intercepted`);
    ok(await env.dispatch('https://images.foodstory.co/x.jpg') === 'passthrough', `${label}: other origin not intercepted`);
    ok(await env.dispatch(base + 'js/app.js', 'cors', 'POST') === 'passthrough', `${label}: POST not intercepted`);

    // Same day, one second before midnight Bangkok: nothing is cleared
    env.now = Date.UTC(2026, 11, 12, 16, 59, 59);
    await env.dispatch(base + 'css/styles.css');
    ok(env.buckets.size === 1 && env.today() === 'mana-dining-v10-2026-12-12', `${label}: 23:59:59 still today's cache`);

    // Midnight Bangkok: first request clears yesterday and caches the core files for the new day
    env.now = Date.UTC(2026, 11, 12, 17, 0, 1);
    env.fetchLog.length = 0;
    r = await env.dispatch(base + 'images/M001.jpg');
    ok(JSON.stringify([...env.buckets.keys()]) === '["mana-dining-v10-2026-12-13"]', `${label}: new day deletes yesterday's cache`);
    ok(r.body === 'net:' + base + 'images/M001.jpg' && !r.fromCache, `${label}: yesterday's image not served after midnight`);
    ok(env.buckets.get('mana-dining-v10-2026-12-13').get(base + 'js/app.js') === 'core:./js/app.js', `${label}: core files cached again for the new day`);
    env.online = false;
    r = await env.dispatch(base + 'js/app.js');
    ok(r && r.body === 'core:./js/app.js', `${label}: offline after midnight uses today's copy`);
    env.online = true;

    // Worker restart later the same day: no second download of the core files
    const restarted = makeEnv(origin, scope, { now: Date.UTC(2026, 11, 13, 3, 0, 0), buckets: env.buckets });
    await restarted.dispatch(base + 'js/app.js');
    ok(restarted.addAllCalls === 0 && env.buckets.size === 1, `${label}: restart same day does not re-download core files`);

    // Offline at the day change: yesterday is still deleted, nothing older than today stays
    const off = makeEnv(origin, scope, { now: Date.UTC(2026, 11, 13, 17, 30, 0), buckets: env.buckets, online: false });
    await off.dispatch(base + 'js/app.js');
    ok(!env.buckets.has('mana-dining-v10-2026-12-13') && [...env.buckets.keys()].every(k => k === 'mana-dining-v10-2026-12-14'), `${label}: offline day change still clears yesterday`);
  }
  // Outside scope on GitHub Pages (another repo on same origin) is not touched
  const gp = makeEnv('https://khatawutt.github.io', '/in-room-express-grab-go/');
  ok(await gp.dispatch('https://khatawutt.github.io/other-repo/js/app.js') === 'passthrough', 'GitHub Pages: other repo path not intercepted');

  console.log(`sw tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
