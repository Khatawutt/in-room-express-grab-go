const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync('js/hours.js', 'utf8'), ctx);
vm.runInNewContext(fs.readFileSync('js/config.js', 'utf8'), ctx);
const H = ctx.window.OrderHours;
const cfg = ctx.window.CONFIG.orderHours;
assert.strictEqual(cfg.stationCutoffs.PIZZA, '21:00');
assert.strictEqual(cfg.close, '21:30');

// Real clock path: a UTC instant -> Bangkok minutes (UTC+7)
const bkk = (h, m) => H.minutesNow('Asia/Bangkok', new Date(Date.UTC(2026, 11, 15, h - 7, m)));
assert.strictEqual(bkk(20, 59), 20 * 60 + 59);
assert.strictEqual(bkk(21, 0), 21 * 60);
assert.strictEqual(bkk(2, 0), 120); // crosses UTC midnight correctly

const eq = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
const at = (h, m) => h * 60 + m;
const T = (h, m) => ({
  pizza: H.isStationOpen(cfg, 'PIZZA', at(h, m)),
  kitchen: H.isStationOpen(cfg, 'KITCHEN', at(h, m)),
  bar: H.isStationOpen(cfg, 'BAR', at(h, m)),
  closedStations: H.closedStations(cfg, at(h, m))
});
const exp = (p, k, b, cs) => ({ pizza: p, kitchen: k, bar: b, closedStations: cs });
eq(T(20, 59), exp(true, true, true, []));
eq(T(21, 0), exp(false, true, true, ['PIZZA']));
eq(T(21, 29), exp(false, true, true, ['PIZZA']));
eq(T(21, 30), exp(false, false, false, []));   // whole shop closed
eq(T(10, 59), exp(false, false, false, []));
eq(T(11, 0), exp(true, true, true, []));

// Mixed cart: pizza + others at 21:05 -> pizza closed, rest still orderable
const cart = [{ id: 'M035', station: 'PIZZA' }, { id: 'K1', station: 'KITCHEN' }, { id: 'B1', station: 'BAR' }];
let p = H.partition(cfg, cart, at(21, 5));
eq(p.closed.map(l => l.id), ['M035']);
eq(p.open.map(l => l.id), ['K1', 'B1']);
p = H.partition(cfg, cart, at(20, 59));
assert.strictEqual(p.closed.length, 0);
p = H.partition(cfg, cart, at(21, 30));
assert.strictEqual(p.open.length, 0);

// No cutoff configured -> behaves like before
const plain = { open: '11:00', close: '21:30', timeZone: 'Asia/Bangkok' };
assert.strictEqual(H.isStationOpen(plain, 'PIZZA', at(21, 15)), true);
eq(H.closedStations(plain, at(21, 15)), []);
console.log('test_hours: all passed');
