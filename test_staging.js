// Server-side cutoff tests against the simulated staging backend (real OrderSystem.gs, in-memory queue).
'use strict';
const { createRuntime } = require('./staging/gas-runtime');
const menu = require('./data/menuData.json').items;
const pizza = menu.find(i => i.id === 'M034'), pizza2 = menu.find(i => /^pizza$/i.test(i.desc || '') && i.id !== 'M034');
const food = menu.find(i => i.id === 'M009');
const drink = menu.find(i => (i.desc || '') === 'น้ำ');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const at = hhmm => { const [h, m] = hhmm.split(':').map(Number); return new Date(Date.UTC(2026, 11, 15, h - 7, m, 0)).toISOString(); };
const line = (i, q = 1, st) => ({ id: i.id, name: i.name, quantity: q, price: i.price, note: '', station: st || 'KITCHEN' });
const total = ls => ls.reduce((s, l) => s + l.price * l.quantity, 0);
const order = (rt, id, ls, extra) => rt.post(Object.assign({ room: 'TEST-ROOM', roomNumber: 'TEST-ROOM', name: 'TEST GUEST', phone: '0000000000', payment: 'Cash', price: total(ls), orderId: id, items: ls }, extra || {}));
const fresh = t => { const rt = createRuntime(); rt.setClock(at(t)); return rt; };

// 1) boundaries
for (const [t, pizzaOk, otherOk] of [['20:59', true, true], ['21:00', false, true], ['21:29', false, true], ['21:30', false, false]]) {
  let rt = fresh(t);
  let r = order(rt, 'p-' + t, [line(pizza)]);
  ok((r.status === 'success') === pizzaOk, t + ' pizza ' + (pizzaOk ? 'accepted' : 'rejected') + ' got ' + r.status + '/' + r.code);
  ok(rt.rowCount() === (pizzaOk ? 1 : 0), t + ' pizza rows=' + rt.rowCount());
  rt = fresh(t);
  r = order(rt, 'k-' + t, [line(food)]);
  ok((r.status === 'success') === otherOk, t + ' kitchen ' + (otherOk ? 'accepted' : 'rejected') + ' got ' + r.status + '/' + r.code);
  rt = fresh(t);
  r = order(rt, 'd-' + t, [line(drink)]);
  ok((r.status === 'success') === otherOk, t + ' drink ' + (otherOk ? 'accepted' : 'rejected'));
  if (t === '21:30') ok(r.code === 'closed_shop', '21:30 whole shop closed code');
}
{ // before opening
  const rt = fresh('10:59'); const r = order(rt, 'early', [line(food)]);
  ok(r.status === 'error' && r.code === 'closed_shop' && rt.rowCount() === 0, '10:59 shop closed, no row');
  const rt2 = fresh('11:00'); ok(order(rt2, 'open', [line(food)]).status === 'success', '11:00 open');
}

// 2) mixed cart at 21:00 → rejection names only pizza, nothing written; resend without pizza succeeds
{
  const rt = fresh('21:00'); const mixed = [line(pizza), line(food, 2), line(drink)];
  const r = order(rt, 'mix-1', mixed);
  ok(r.status === 'error' && r.code === 'closed_items', 'mixed rejected');
  ok(r.closedItems.length === 1 && r.closedItems[0].id === 'M034', 'only the pizza is listed closed');
  ok(rt.rowCount() === 0, 'mixed: no sheet rows');
  ok(rt.get({ action: 'getOrders' }).orders.length === 0, 'mixed: kitchen queue empty');
  const rest = [line(food, 2), line(drink)];
  const r2 = order(rt, 'mix-2', rest);
  ok(r2.status === 'success', 'remaining items accepted');
  const q = rt.get({ action: 'getOrders' }).orders;
  ok(q.length === 1 && q[0].orderId === 'mix-2' && q[0].items.length === 2, 'queue read-back has exactly the remaining 2 lines');
  ok(!q[0].items.some(i => /Pizza/.test(i.name)), 'queue has no pizza');
  // 3) pricing: server bill equals the same total computed for the remaining items
  ok(r2.bill && Math.abs(r2.bill.total - total(rest)) < 0.011, 'bill total ' + (r2.bill && r2.bill.total) + ' = cart total ' + total(rest));
  ok(Math.abs(r2.bill.subtotal + r2.bill.serviceCharge + r2.bill.vat - r2.bill.total) < 0.011, 'subtotal+SC+VAT = total');
  ok(String(q[0].price) === String(total(rest)), 'queue stored price = remaining total');
}

// 4) device clock skew: client claims a different time; only the server clock counts
{
  const rt = fresh('21:05'); // server says pizza closed
  const r = order(rt, 'skew-fast', [line(pizza)], { clientTime: '2026-12-15T20:00:00+07:00', deviceNow: at('20:00'), timestamp: at('20:00') });
  ok(r.status === 'error' && r.code === 'closed_items' && rt.rowCount() === 0, 'device clock slow (says 20:00) cannot beat server 21:05');
  const rt2 = fresh('20:55'); // server says pizza still open though device claims 21:40
  const r2 = order(rt2, 'skew-slow', [line(pizza)], { clientTime: '2026-12-15T21:40:00+07:00', deviceNow: at('21:40') });
  ok(r2.status === 'success' && rt2.rowCount() === 1, 'device clock fast (says 21:40) does not block when server is 20:55');
  const rt3 = fresh('21:31');
  ok(order(rt3, 'skew-shop', [line(food)], { clientTime: '2026-12-15T12:00:00+07:00' }).code === 'closed_shop', 'device says noon, server 21:31 → closed');
}

// 5) trusted station: spoofed / missing / stale items
{
  const rt = fresh('21:10');
  const spoof = order(rt, 'spoof', [line(pizza, 1, 'KITCHEN')]);
  ok(spoof.code === 'closed_items' && rt.rowCount() === 0, 'pizza labelled KITCHEN by client is still treated as pizza');
  const noStation = order(rt, 'nostn', [Object.assign(line(pizza2 || pizza), { station: '' })]);
  ok(noStation.code === 'closed_items', 'pizza without station rejected');
  const stale = order(rt, 'stale', [line(food), { id: 'M9999', name: 'Removed Dish', quantity: 1, price: 100 }]);
  ok(stale.code === 'unknown_item' && rt.rowCount() === 0, 'stale/unknown item rejected, nothing written');
  const byName = order(rt, 'byname', [{ name: pizza.name, quantity: 1, price: pizza.price }]);
  ok(byName.code === 'closed_items', 'pizza with no id resolved by menu name');
  const fakeBar = order(rt, 'fakebar', [line(food, 1, 'BAR'), line(drink, 1, 'PIZZA')]);
  ok(fakeBar.status === 'success', 'client-claimed PIZZA on a drink does not block it (station is from trusted menu)');
}

// 6) duplicate submissions
{
  const rt = fresh('20:30'); const ls = [line(pizza), line(food)];
  const a = order(rt, 'dup-1', ls), b = order(rt, 'dup-1', ls), c = order(rt, 'dup-1', ls);
  ok(a.status === 'success' && !a.duplicate && b.duplicate && c.duplicate, 'second/third send flagged duplicate');
  ok(rt.rowCount() === 2, 'duplicate send keeps 2 rows (one order of 2 lines), got ' + rt.rowCount());
  ok(rt.get({ action: 'getOrders' }).orders.length === 1, 'queue has 1 order');
  rt.setClock(at('21:10')); // retry after cutoff of an order that was already accepted
  const d = order(rt, 'dup-1', ls);
  ok(d.status === 'success' && d.duplicate && rt.rowCount() === 2, 'late retry of an already-accepted order is a duplicate success, no new rows');
  // repeated rejected submit never writes
  rt.reset(); for (let i = 0; i < 3; i++) order(rt, 'rej-same', [line(pizza)]);
  ok(rt.rowCount() === 0, 'repeated rejected submit writes nothing');
  // same fixed cart after trimming, double click → 1 order
  rt.reset(); order(rt, 'ok-1', [line(food)]); order(rt, 'ok-1', [line(food)]);
  ok(rt.get({ action: 'getOrders' }).orders.length === 1, 'double click after removal → 1 queue entry');
}

// 7) kitchen queue flow still works (print mark) and enforcement flag off keeps production behavior
{
  const rt = fresh('20:40'); order(rt, 'print-1', [line(pizza), line(food)]);
  const m = rt.post({ action: 'markPrinted', token: rt.token(), orderId: 'print-1', route: 'PIZZA' });
  ok(m.status === 'success', 'markPrinted PIZZA works on staging queue');
  ok(rt.get({ action: 'getOrders' }).orders[0].printed === 'PIZZA', 'queue shows printed PIZZA');
  const off = createRuntime({ enforce: false }); off.setClock(at('21:45'));
  ok(order(off, 'off-1', [line(pizza)]).status === 'success', 'ORDER_HOURS_ENFORCE off → old behaviour (production unchanged)');
}

// 8) hoursStatus: server clock read-only endpoint (used by the page instead of the device clock)
{
  const rt = fresh('21:00'); const h = rt.get({ action: 'hoursStatus' });
  ok(h.status === 'success' && h.serverTime === '21:00' && h.serverMs === new Date(at('21:00')).getTime() && h.timeZone === 'Asia/Bangkok', 'hoursStatus reports server Bangkok time');
  ok(h.rules.stationCutoffs.PIZZA === '21:00' && h.rules.close === '21:30' && h.enforced === true, 'hoursStatus reports rules');
  ok(rt.rowCount() === 0, 'hoursStatus writes nothing');
}

console.log('staging server tests: passed=' + pass + ' failed=' + fail);
process.exit(fail ? 1 : 0);
