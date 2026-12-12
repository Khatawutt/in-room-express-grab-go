// Unit test for sw.js fetch strategy (mocked Service Worker globals). Run: node test_sw.js
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/sw.js', 'utf8');

let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; } else { fail++; console.log('FAIL', msg); } }

function makeEnv(origin, scopePath, { online = true } = {}) {
  const store = new Map();
  const fetchLog = [];
  const listeners = {};
  const env = {
    online,
    fetchLog,
    store,
    listeners,
  };
  const caches = {
    open: async () => ({
      addAll: async urls => urls.forEach(u => store.set(new URL(u, origin + scopePath).href, 'core:' + u)),
      put: async (req, res) => store.set(req.url, res.body),
    }),
    keys: async () => ['mana-dining-v7', 'mana-dining-v8'],
    delete: async () => true,
    match: async (req, opts) => {
      const href = typeof req === 'string' ? new URL(req, origin + scopePath).href : req.url;
      const key = opts && opts.ignoreSearch ? href.split('?')[0] : href;
      return store.has(key) ? { body: store.get(key), status: 200, fromCache: true } : undefined;
    },
  };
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
  vm.runInNewContext(src, { self, caches, fetch, URL, Promise, console });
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
    let installDone; env.listeners.install({ waitUntil: p => { installDone = p; } }); await installDone;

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
    env.store.set(base + 'images/M001.jpg', 'cached-img');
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
  }
  // Outside scope on GitHub Pages (another repo on same origin) is not touched
  const gp = makeEnv('https://khatawutt.github.io', '/in-room-express-grab-go/');
  ok(await gp.dispatch('https://khatawutt.github.io/other-repo/js/app.js') === 'passthrough', 'GitHub Pages: other repo path not intercepted');

  console.log(`sw tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
