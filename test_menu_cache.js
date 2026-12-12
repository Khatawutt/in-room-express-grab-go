// node test_menu_cache.js — the menu saved on the guest's phone lasts one Bangkok day only (no network).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let passed = 0, failed = 0;
function check(name, ok) { if (ok) { passed++; console.log('PASS', name); } else { failed++; console.log('FAIL', name); } }

const KEY = 'mana_menu_cache';
const item = (id, name) => ({ id, desc: 'Pizza', name, name_th: name, name_en: name, name_zh: '', price: 390, image: '', seq: 0 });

function makeMenu(now) {
  const ls = new Map();
  const env = { now, ls };
  class FakeDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(env.now); }
    static now() { return env.now; }
  }
  const ctx = {
    console: { log() {}, warn() {} },
    Date: FakeDate,
    localStorage: {
      getItem: k => (ls.has(k) ? ls.get(k) : null),
      setItem: (k, v) => ls.set(k, String(v)),
      removeItem: k => ls.delete(k),
    },
    // Sheet CSV is down; the snapshot JSON answers with a "fresh" menu
    AbortController, setTimeout, clearTimeout,
    fetch: async url => {
      if (env.down || String(url).includes('docs.google.com')) throw new TypeError('offline');
      if (String(url).startsWith('data/menuData.json')) return { ok: true, status: 200, json: async () => ({ items: [item('M002', 'Fresh')] }) };
      throw new TypeError('unexpected ' + url);
    },
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
  };
  ctx.window = ctx; ctx.window.dispatchEvent = () => {};
  vm.createContext(ctx);
  for (const f of ['js/config.js', 'data/ratchayothin-photo-fallbacks.js', 'js/menu.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, { filename: f });
  }
  env.Menu = ctx.window.Menu;
  env.save = ts => ls.set(KEY, JSON.stringify({ ts, items: [item('M001', 'Saved')] }));
  return env;
}

(async () => {
  const at = (d, h, m) => Date.UTC(2026, 11, d, h - 7, m); // Bangkok wall clock -> UTC ms

  // Saved 08:00, read 23:59 the same day -> instant from the phone
  let e = makeMenu(at(12, 23, 59)); e.save(at(12, 8, 0));
  let r = await e.Menu.loadMenu();
  check('same Bangkok day: menu from phone cache', r.source === 'cache' && r.items[0].id === 'M001');

  // Saved 23:50, read 00:05 the next day (only 15 minutes later) -> cleared
  e = makeMenu(at(13, 0, 5)); e.save(at(12, 23, 50));
  r = await e.Menu.loadMenu();
  check('next Bangkok day: yesterday\'s menu not used', r.source !== 'cache' && r.items[0].id === 'M002');
  const after = JSON.parse(e.ls.get(KEY) || 'null');
  check('next Bangkok day: phone cache replaced with today\'s menu', after && after.items[0].id === 'M002' && after.ts === at(13, 0, 5));

  // Broken entry is removed, not kept
  e = makeMenu(at(12, 12, 0)); e.ls.set(KEY, JSON.stringify({ ts: 0, items: [] }));
  r = await e.Menu.loadMenu();
  check('broken phone cache ignored', r.source !== 'cache');

  // Yesterday's entry is deleted from the phone even when every menu source is down
  e = makeMenu(at(14, 9, 0)); e.save(at(13, 9, 0)); e.down = true;
  try { await e.Menu.loadMenu(); } catch (err) { /* menu unavailable is expected here */ }
  check('expired entry deleted even with no network', !e.ls.has(KEY));

  console.log(`menu cache tests: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
