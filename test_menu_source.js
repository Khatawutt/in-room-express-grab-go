// node test_menu_source.js — guards the guest menu source (no network).
// The menu must come from Menu Master, never from the Express_Dining_Orders
// spreadsheet whose tabs hold guest orders.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ORDERS_SPREADSHEET = '1cqtqFcxvCM_l6aZpkscfP76ndsg5RyM7Qv92-Qmb_EU';
const MENU_MASTER = '1MWkR54_sV-OefojejA03-qxS4Eo0apkkGXu2jNaboHk';
const MENU_GID = '20241106';

let passed = 0;
let failed = 0;
function check(name, ok) {
  if (ok) { passed++; console.log('PASS', name); } else { failed++; console.log('FAIL', name); }
}

const ctx = { window: {}, console };
ctx.window.window = ctx.window;
vm.createContext(ctx);
for (const f of ['js/config.js', 'data/ratchayothin-photo-fallbacks.js', 'js/menu.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, { filename: f });
}
const C = ctx.window.CONFIG;
const Menu = ctx.window.Menu;

check('sheetCsvUrl does not point at the orders spreadsheet', !C.sheetCsvUrl.includes(ORDERS_SPREADSHEET));
check('sheetCsvUrl points at Menu Master', C.sheetCsvUrl.includes(MENU_MASTER) && C.sheetCsvUrl.includes('gid=' + MENU_GID));

const gs = fs.readFileSync(path.join(__dirname, 'apps-script/ImageUpload.gs'), 'utf8');
check('ImageUpload.gs reads the same Menu Master', gs.includes("SPREADSHEET_ID = '" + MENU_MASTER + "'") && gs.includes('MENU_SHEET_GID = ' + MENU_GID));

// Menu Master rows parse; "พร้อมขาย" and "งดขายชั่วคราว" show (the latter flagged unavailable), while other statuses stay hidden.
const csv = [
  'ID,Status,Category,Subcategory,Name TH,Name EN,Name CHI,Price (THB),Delivery Price (THB),Image Preview,Image URL,Notes',
  'M900,พร้อมขาย,Food,Pizza,พิซซ่าทดสอบ,Test Pizza,测试披萨,390,450,,https://images.foodstory.co/restaurant/1d843830-1d8e-404c-b6ae-ef20152653ab/x.jpg,',
  'M901,งดขายชั่วคราว,Food,Pizza,พิซซ่าหมด,Sold Out Pizza,,390,450,,,',
  'M902,เลิกขาย,Food,Pizza,พิซซ่าเลิกขาย,Discontinued Pizza,,390,450,,,',
  'M011,พร้อมขาย,Food,Appetizer,หมูซัมเมอร์,Summer Pork,,189,220,,,'
].join('\n');
const items = Menu.itemsFromCsv(csv);
check('on-sale and temporarily unavailable rows are shown while discontinued rows stay hidden',
  items.length === 3 && !items.some(i => i.id === 'M902'));
check('งดขายชั่วคราว is flagged unavailable:true and พร้อมขาย is unavailable:false',
  items.find(i => i.id === 'M901').unavailable === true && items.find(i => i.id === 'M900').unavailable === false);
check('in-room price, not delivery price', items.find(i => i.id === 'M900').price === 390);
check('three languages kept', (() => { const i = items.find(x => x.id === 'M900'); return i.name_th && i.name_en && i.name_zh; })());
check('blank Image URL uses Ratchayothin fallback photo', /1d843830-1d8e-404c-b6ae-ef20152653ab/.test(items.find(i => i.id === 'M011').image));
check('orders-tab CSV is rejected (no menu columns)', (() => {
  try { Menu.itemsFromCsv('Timestamp,Room,Menu Details,Total Price,Status\n1,101,x,100,New'); return false; } catch (e) { return true; }
})());

// Recommended pizza stays in Recommend and also shows in the Pizza tab.
const recItems = Menu.itemsFromCsv([
  'ID,Status,Category,Subcategory,Name TH,Name EN,Name CHI,Price (THB),Delivery Price (THB),Image Preview,Image URL,Notes',
  'M037,พร้อมขาย,Best Sellers,Recommendation👍🏻,พิซซ่าทรัฟเฟิลพาร์มาแฮม,Pizza Truffle Parma Ham,松露火腿披萨,590,760,,,',
  'M046,พร้อมขาย,Best Sellers,Recommendation👍🏻,ยำเนื้อย่างแม่ชี,Mae Chee Spicy Beef Salad,,250,300,,,'
].join('\n'));
check('recommended pizza also listed under Pizza', (() => {
  const p = recItems.find(i => i.id === 'M037');
  return p.desc === 'Recommend' && Array.from(p.alsoIn).join() === 'Pizza';
})());
check('Thai yum is not pushed into Salad', recItems.find(i => i.id === 'M046').alsoIn.length === 0);

// Snapshot fallback is current and well-formed.
const snap = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/menuData.json'), 'utf8'));
check('snapshot has items with id, Thai name and price', snap.items.length > 100 && snap.items.every(i => i.id && i.name_th && i.price > 0));
check('snapshot has no other-restaurant photos', !snap.items.some(i => String(i.image).includes('47f6102c-ca12-49bb-ace4-0f7cd19561b3')));
check('snapshot has no guest-order fields', !snap.items.some(i => 'room' in i || 'timestamp' in i));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
