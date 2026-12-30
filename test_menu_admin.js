// node test_menu_admin.js — dev mode "เพิ่มเมนู" + menu photo writes (no network, simulated Menu Master).
// Layout mirrors the real spreadsheet: source tab has title rows 1-4, header row 5, items from row 6;
// Menu_POS_Export (gid 20241106) is one ARRAYFORMULA over a fixed source range.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) { passed++; console.log('PASS', name); } else { failed++; console.log('FAIL', name); }
}

const SOURCE = 'MANA Ratchayothin Database - Menu_Master';
const HEAD = ['ID', 'Status', 'Category', 'Subcategory', 'Name TH', 'Name EN', 'Name CHI', 'Price (THB)',
  'Delivery Price (THB)', 'Image Preview', 'Image URL', 'Notes'];

class Sheet {
  constructor(name, id, rows, formulas) {
    this.name = name; this.id = id;
    this.rows = rows.map(r => r.slice());
    this.formulas = {}; // "r,c" (1-based) → R1C1-ish formula text
    Object.assign(this.formulas, formulas || {});
    this.maxRows = Math.max(this.rows.length, 10);
    this.formatCopies = [];
  }
  getName() { return this.name; }
  getSheetId() { return this.id; }
  getMaxRows() { return this.maxRows; }
  insertRowsAfter(after, n) { this.maxRows += n; }
  insertRowAfter(after) {
    this.rows.splice(after, 0, new Array(HEAD.length).fill(''));
    const moved = {};
    Object.keys(this.formulas).forEach(k => {
      const [r, c] = k.split(',').map(Number);
      moved[(r > after ? r + 1 : r) + ',' + c] = this.formulas[k];
    });
    this.formulas = moved;
    this.maxRows += 1;
  }
  cell(r, c) { return (this.rows[r - 1] || [])[c - 1]; }
  set(r, c, v) {
    while (this.rows.length < r) this.rows.push(new Array(HEAD.length).fill(''));
    this.rows[r - 1][c - 1] = v;
    delete this.formulas[r + ',' + c];
  }
  getDataRange() {
    let last = this.rows.length;
    while (last > 0 && this.rows[last - 1].every(v => v === '')) last--;
    return { getValues: () => this.rows.slice(0, last).map(r => r.slice()) };
  }
  getRange(r, c, nr, nc) {
    const sh = this;
    nr = nr || 1; nc = nc || 1;
    return {
      setValue(v) { sh.set(r, c, v); },
      setValues(vs) { vs.forEach((row, i) => row.forEach((v, j) => sh.set(r + i, c + j, v))); },
      getFormula() { return sh.formulas[r + ',' + c] || ''; },
      getFormulaR1C1() { return sh.formulas[r + ',' + c] || ''; },
      setFormula(f) { sh.formulas[r + ',' + c] = f; },
      setFormulaR1C1(f) { sh.formulas[r + ',' + c] = f; },
      copyTo(target, type) { sh.formatCopies.push({ from: r, type }); }
    };
  }
}

function makeBook(itemCount, { footer = false } = {}) {
  const rows = [
    ['MANA Ratchayothin Menu', '', '', '', '', '', '', '', '', '', '', ''],
    ['รวม 232 รายการ', '', '', '', '', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', '', '', '', '', ''],
    ['Tip: แก้ที่แท็บนี้', '', '', '', '', '', '', '', '', '', '', ''],
    HEAD.slice()
  ];
  const pairs = [['Food Menu', 'Yum'], ['Beverage', 'Wine'], ['Best Sellers', 'Recommendation👍🏻']];
  const formulas = {};
  for (let i = 1; i <= itemCount; i++) {
    const [cat, sub] = pairs[i % pairs.length];
    const id = 'M' + String(i).padStart(3, '0');
    rows.push([id, 'พร้อมขาย', cat, sub, 'เมนู ' + i, 'Dish ' + i, '菜 ' + i, 100 + i, 130 + i,
      '🖼️ ดูรูปภาพ', i % 2 ? 'https://example.test/' + id + '.jpg' : '', '']);
    formulas[(rows.length) + ',10'] = '=HYPERLINK(R[0]C[1],"🖼️ ดูรูปภาพ")';
  }
  if (footer) rows.push(['', '', '', '', 'หมายเหตุท้ายตาราง', '', '', '', '', '', '', '']);
  const lastItemRow = 5 + itemCount;
  const source = new Sheet(SOURCE, 111, rows, formulas);
  const exportRows = [HEAD.slice()];
  for (let i = 6; i <= lastItemRow; i++) exportRows.push(rows[i - 1].slice());
  const exp = new Sheet('Menu_POS_Export', 20241106, exportRows, {
    '2,1': "=ARRAYFORMULA(IF('" + SOURCE + "'!A6:L" + lastItemRow + "=\"\",\"\",'" + SOURCE + "'!A6:L" + lastItemRow + "))"
  });
  exp.maxRows = exportRows.length; // export tab has exactly enough rows today
  return { source, exp, book: { getSheets: () => [source, exp], getSheetByName: n => [source, exp].find(s => s.name === n) || null } };
}

function loadContext(book, props) {
  const lockCalls = { wait: 0, try: 0 };
  const drive = [];
  const ctx = {
    console: { log() {}, error() {}, info() {} },
    JSON, Date, Math, Number, String, Object, Array, RegExp, Error, Buffer,
    SpreadsheetApp: {
      openById: id => { if (id !== '1MWkR54_sV-OefojejA03-qxS4Eo0apkkGXu2jNaboHk') throw new Error('wrong spreadsheet ' + id); return book; },
      getActive: () => { throw new Error('must not use active spreadsheet for menu'); },
      getActiveSpreadsheet: () => { throw new Error('orders spreadsheet must not be opened for menu actions'); },
      CopyPasteType: { PASTE_FORMAT: 'PASTE_FORMAT' },
      flush() {}
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (props[k] == null ? null : props[k]),
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    LockService: { getScriptLock: () => ({ waitLock() { lockCalls.wait++; }, tryLock() { lockCalls.try++; return true; }, releaseLock() {} }) },
    ContentService: { createTextOutput: s => ({ body: JSON.parse(s), setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    Utilities: {
      formatDate: () => '2026-12-08 12:00',
      base64Decode: s => Buffer.from(s, 'base64'),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name })
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'A' }, Permission: { VIEW: 'V' },
      getFoldersByName: () => ({ hasNext: () => false }),
      createFolder: () => ({
        searchFiles: () => ({ hasNext: () => false }),
        createFile: blob => { drive.push(blob); return { getId: () => 'FILE' + drive.length, setSharing() {} }; }
      })
    }
  };
  vm.createContext(ctx);
  for (const f of ['apps-script/OrderSystem.gs', 'apps-script/ImageUpload.gs']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, { filename: f });
  }
  return { ctx, lockCalls, drive };
}

const PROPS = { DEV_USER: 'dev-test', DEV_PASS: 'pass-test' };
const AUTH = { user: 'dev-test', pass: 'pass-test' };
const post = (ctx, body) => ctx.doPost({ postData: { contents: JSON.stringify(body) } }).body;
const good = extra => Object.assign({
  action: 'addMenuItem', nameTh: 'ยำทดสอบ', nameEn: 'Test Salad', nameZh: '测试沙拉',
  category: 'Food Menu', subcategory: 'Yum', price: 189, deliveryPrice: 245, status: 'พร้อมขาย'
}, AUTH, extra || {});

// 1. Auth
{
  const { source, book } = makeBook(232);
  const { ctx } = loadContext(book, PROPS);
  const before = source.rows.length;
  check('wrong password → unauthorized', post(ctx, good({ pass: 'nope' })).message === 'unauthorized');
  check('no rows written when unauthorized', source.rows.length === before);
  const { ctx: noProps } = loadContext(makeBook(3).book, {});
  check('missing DEV_USER/DEV_PASS → unauthorized (even with empty creds)', post(noProps, good({ user: '', pass: '' })).message === 'unauthorized');
}

// 2. Happy path: M233 lands right after M232 and the export formula grows to include it
{
  const { source, exp, book } = makeBook(232);
  const { ctx, lockCalls } = loadContext(book, PROPS);
  const res = post(ctx, good());
  check('add → success with id M233', res.status === 'success' && res.item && res.item.id === 'M233');
  const row = source.rows[237]; // sheet row 238
  check('new row written at sheet row 238 (after M232)', row[0] === 'M233' && source.rows[236][0] === 'M232');
  check('row values in Menu Master column order', row[1] === 'พร้อมขาย' && row[2] === 'Food Menu' && row[3] === 'Yum'
    && row[4] === 'ยำทดสอบ' && row[5] === 'Test Salad' && row[6] === '测试沙拉' && row[7] === 189 && row[8] === 245);
  check('image url empty, notes say added from dev mode', row[10] === '' && /^เพิ่มจาก dev mode/.test(row[11]));
  check('Image Preview formula copied from the row above', source.formulas['238,10'] === '=HYPERLINK(R[0]C[1],"🖼️ ดูรูปภาพ")');
  check('row format copied from the row above', source.formatCopies.some(x => x.from === 237 && x.type === 'PASTE_FORMAT'));
  check('export formula now ends at row 238', /A6:L238=""/.test(exp.formulas['2,1']) && /A6:L238\)\)$/.test(exp.formulas['2,1'])
    && !/L237/.test(exp.formulas['2,1']));
  check('export tab has enough rows for 233 items (+ header)', exp.getMaxRows() >= 234);
  check('export tab values were not written directly', exp.rows.length === 233);
  check('uses script lock, not the orders lock path', lockCalls.wait === 1 && lockCalls.try === 0);
  check('response reports export extended', res.exported === true);

  const res2 = post(ctx, good({ nameTh: 'ไวน์ทดสอบ', category: 'Beverage', subcategory: 'Wine', deliveryPrice: '' }));
  check('second add → M234 at row 239, export → 239', res2.item.id === 'M234' && source.rows[238][0] === 'M234'
    && /A6:L239\)\)$/.test(exp.formulas['2,1']));
  check('empty delivery price stays blank', source.rows[238][8] === '');
}

// 3. Validation
{
  const { source, book } = makeBook(10);
  const { ctx } = loadContext(book, PROPS);
  const n = source.rows.length;
  check('missing Thai name rejected', post(ctx, good({ nameTh: '  ' })).message === 'Name TH is required');
  check('price 0 rejected', post(ctx, good({ price: 0 })).status === 'error');
  check('price text rejected', post(ctx, good({ price: 'abc' })).status === 'error');
  check('negative delivery rejected', post(ctx, good({ deliveryPrice: -5 })).message === 'bad delivery price');
  check('unknown category pair rejected', post(ctx, good({ subcategory: 'Sushi' })).message === 'unknown category');
  check('category must match subcategory', post(ctx, good({ category: 'Beverage', subcategory: 'Yum' })).message === 'unknown category');
  check('duplicate Thai name rejected', post(ctx, good({ nameTh: 'เมนู 3' })).message === 'duplicate name');
  check('nothing written by rejected requests', source.rows.length === n);
  const odd = post(ctx, good({ nameTh: 'เมนูงด', status: 'hacked' }));
  check('unknown status falls back to พร้อมขาย', odd.item.status === 'พร้อมขาย');
  const paused = post(ctx, good({ nameTh: 'เมนูงดขาย', status: 'งดขายชั่วคราว' }));
  check('งดขายชั่วคราว accepted', paused.status === 'success' && paused.item.status === 'งดขายชั่วคราว');
}

// 4. Rows below the table (footer) stay below the new item
{
  const { source, book } = makeBook(5, { footer: true });
  const { ctx } = loadContext(book, PROPS);
  post(ctx, good());
  check('new item inserted before the footer', source.rows[10][0] === 'M006' && source.rows[11][4] === 'หมายเหตุท้ายตาราง');
}

// 5. Photo upload writes to the source tab, never into the ARRAYFORMULA export tab
{
  const { source, exp, book } = makeBook(232);
  const { ctx } = loadContext(book, PROPS);
  const formula = exp.formulas['2,1'];
  const res = post(ctx, Object.assign({ action: 'uploadImage', id: 'M010', data: Buffer.from('img').toString('base64'), mime: 'image/webp' }, AUTH));
  check('upload → success', res.status === 'success' && /^https:\/\/lh3\.googleusercontent\.com\/d\/FILE1=w1080$/.test(res.url));
  check('Image URL written on source row of M010', source.rows[14][0] === 'M010' && source.rows[14][10] === res.url);
  check('export tab untouched by upload', exp.formulas['2,1'] === formula && exp.rows[10][10] !== res.url);
  check('upload for unknown id rejected before saving a file', post(ctx, Object.assign({ action: 'uploadImage', id: 'M999', data: 'aW1n' }, AUTH)).message === 'menu id not found');
  check('upload unauthorized', post(ctx, { action: 'uploadImage', id: 'M010', data: 'aW1n', user: 'x', pass: 'y' }).message === 'unauthorized');
  const imgs = ctx.doGet({ parameter: { action: 'images' } }).body;
  check('images map read from source tab (header row 5)', imgs.status === 'success' && imgs.images.M010 === res.url
    && imgs.images.M001 === 'https://example.test/M001.jpg' && !imgs.images.ID && Object.keys(imgs.images).length === 117);
}

// 6. Frontend: config categories parse to real chips, and the instant-add CSV path works
{
  const ctx = { window: {}, console };
  ctx.window.window = ctx.window;
  vm.createContext(ctx);
  for (const f of ['js/config.js', 'data/ratchayothin-photo-fallbacks.js', 'js/menu.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, { filename: f });
  }
  const C = ctx.window.CONFIG, Menu = ctx.window.Menu;
  const cats = C.menuCategories || [];
  check('config lists 24 Menu Master category pairs', cats.length === 24 && new Set(cats.map(p => p.join('|'))).size === 24);
  const known = new Set(['Recommend', 'Pizza', 'Appetizer', 'Salad', 'Pasta', 'Steak', 'ยำ', 'ทอด', 'ย่าง', 'ต้ม', 'ผัด',
    'ข้าว', 'นู๊ดเดิ้ล', 'โปรโมชัน', 'Cake & Bakery', 'น้ำ']);
  const cell = v => '"' + String(v).replace(/"/g, '""') + '"';
  const unmapped = cats.filter(([cat, sub]) => {
    const csv = 'ID,Status,Category,Subcategory,Name TH,Name EN,Name CHI,Price (THB),Image URL\n'
      + ['M900', 'พร้อมขาย', cat, sub, 'ทดสอบ "พิเศษ", ใหม่', 'Test', '', 99, ''].map(cell).join(',');
    const it = Menu.itemsFromCsv(csv)[0];
    return !it || !known.has(it.desc) || it.name_th !== 'ทดสอบ "พิเศษ", ใหม่' || it.price !== 99;
  });
  check('every category pair maps to an existing chip (quotes/commas safe)', unmapped.length === 0);
  if (unmapped.length) console.log('  unmapped:', JSON.stringify(unmapped));
}

// 7. Static wiring checks
{
  const app = fs.readFileSync(path.join(__dirname, 'js/app.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const i18n = fs.readFileSync(path.join(__dirname, 'js/i18n.js'), 'utf8');
  const gs = fs.readFileSync(path.join(__dirname, 'apps-script/OrderSystem.gs'), 'utf8');
  check('doPost routes addMenuItem before the orders lock',
    gs.indexOf("data.action === 'addMenuItem'") > 0 && gs.indexOf("data.action === 'addMenuItem'") < gs.indexOf('LockService.getScriptLock()'));
  check('dev bar has the add-menu button', app.includes('data-action="dev-add-menu"'));
  check('add-menu dialog exists', html.includes('id="add-menu-form"') && html.includes('id="add-menu-cat"'));
  check('addMenu keys in th/en/zh', (i18n.match(/addMenuTitle:/g) || []).length === 3 && (i18n.match(/addMenuSaved:/g) || []).length === 3);
  check('no dev credentials in source', !/pass-test|dev-test/.test(app + gs));
  check('doPost routes setMenuStatus before the orders lock',
    gs.indexOf("data.action === 'setMenuStatus'") > 0 && gs.indexOf("data.action === 'setMenuStatus'") < gs.indexOf('LockService.getScriptLock()'));
}

// 8. Menu availability admin: getMenuAdmin + setMenuStatus (single, batch, unlockAll, KDS token auth)
{
  const { source, exp, book } = makeBook(10);
  const props = Object.assign({ KDS_ACTION_TOKEN: 'kds-secret-123' }, PROPS);
  const { ctx } = loadContext(book, props);
  const formulaBefore = exp.formulas['2,1'];

  const list1 = ctx.doGet({ parameter: { action: 'getMenuAdmin' } }).body;
  check('getMenuAdmin returns all 10 items and 0 unavailable initially',
    list1.status === 'success' && list1.items.length === 10 && list1.unavailableCount === 0 && list1.availableCount === 10);

  check('setMenuStatus rejects missing/wrong token',
    post(ctx, { action: 'setMenuStatus', id: 'M002', status: 'งดขายชั่วคราว', token: 'wrong' }).message === 'KDS authorization failed');

  const lock1 = post(ctx, { action: 'setMenuStatus', id: 'M002', status: 'งดขายชั่วคราว', token: 'kds-secret-123' });
  check('setMenuStatus locks single menu item with KDS token and syncs property',
    lock1.status === 'success' && lock1.changedCount === 1 && JSON.stringify(lock1.unavailableIds) === '["M002"]'
    && source.rows[6][0] === 'M002' && source.rows[6][1] === 'งดขายชั่วคราว'
    && props.MENU_UNAVAILABLE_JSON && JSON.parse(props.MENU_UNAVAILABLE_JSON).ids[0] === 'M002');
  check('setMenuStatus leaves export ARRAYFORMULA untouched', exp.formulas['2,1'] === formulaBefore);

  const batch = post(ctx, {
    action: 'setMenuStatus',
    updates: [{ id: 'M004', status: 'unavailable' }, { id: 'M005', status: 'งดขายชั่วคราว' }, { id: 'M002', status: 'available' }],
    token: 'kds-secret-123'
  });
  check('setMenuStatus batch updates multiple items cleanly',
    batch.status === 'success' && batch.changedCount === 3 && JSON.stringify(batch.unavailableIds) === '["M004","M005"]'
    && source.rows[6][1] === 'พร้อมขาย' && source.rows[8][1] === 'งดขายชั่วคราว' && source.rows[9][1] === 'งดขายชั่วคราว');

  check('setMenuStatus rejects unknown menu ID without partial writes',
    post(ctx, { action: 'setMenuStatus', id: 'M999', status: 'งดขายชั่วคราว', token: 'kds-secret-123' }).status === 'error');

  const list2 = ctx.doGet({ parameter: { action: 'getMenuAdmin' } }).body;
  check('getMenuAdmin reflects updated availability counts',
    list2.unavailableCount === 2 && list2.availableCount === 8 && list2.items.find(i => i.id === 'M004').unavailable === true);

  const unlocked = post(ctx, { action: 'setMenuStatus', unlockAll: true, token: 'kds-secret-123' });
  check('setMenuStatus unlockAll restores every paused menu to พร้อมขาย',
    unlocked.status === 'success' && unlocked.changedCount === 2 && unlocked.unavailableIds.length === 0
    && source.rows[8][1] === 'พร้อมขาย' && source.rows[9][1] === 'พร้อมขาย');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
