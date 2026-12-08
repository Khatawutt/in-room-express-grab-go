const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const context = {
  window: { CONFIG: { sheetCsvUrl: '', appsScriptUrl: '' } },
  console,
  setTimeout,
  clearTimeout,
  fetch,
  AbortController
};
vm.runInNewContext(fs.readFileSync('js/menu.js', 'utf8'), context);

const selectFeaturedPicks = context.window.Menu.selectFeaturedPicks;
const items = [
  { id: 'best-1', desc: 'Recommend', price: 120 },
  { id: 'best-2', desc: 'Recommend', price: 130 },
  { id: 'best-3', desc: 'Recommend', price: 140 },
  { id: 'best-4', desc: 'Recommend', price: 150 },
  { id: 'other-1', desc: 'Pizza', price: 100 },
  { id: 'other-2', desc: 'Steak', price: 220 },
  { id: 'other-3', desc: 'Wine', price: 300 },
  { id: 'other-4', desc: 'Wine', price: 400 },
  { id: 'other-5', desc: 'Wine', price: 500 },
  { id: 'other-6', desc: 'Wine', price: 600 }
];

const picks = selectFeaturedPicks(items, 8);
assert.deepStrictEqual(
  Array.from(picks, item => item.id),
  ['best-1', 'best-2', 'best-3', 'best-4', 'other-6', 'other-5', 'other-4', 'other-3']
);
assert.deepStrictEqual(
  Array.from(picks.slice(4), item => item.desc),
  ['Wine', 'Wine', 'Wine', 'Wine'],
  'premium picks keep their original menu category'
);

const fewPremium = selectFeaturedPicks([
  { id: 'best-a', desc: 'Recommend', price: 100 },
  { id: 'best-b', desc: 'Recommend', price: 120 },
  { id: 'best-c', desc: 'Recommend', price: 140 },
  { id: 'other-a', desc: 'Steak', price: 500 }
], 4);
assert.deepStrictEqual(
  Array.from(fewPremium, item => item.id),
  ['best-a', 'best-b', 'other-a', 'best-c']
);

console.log('Featured menu picks tests passed.');
