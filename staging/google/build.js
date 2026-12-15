// Builds staging/google/OrderSystem.staging.gs = real OrderSystem.gs + staging-only changes + test harness.
// STAGING ONLY. Paste into a SEPARATE test spreadsheet's Apps Script project (never the live one).
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
const { buildTrustedStations } = require('../gas-runtime');
let src = fs.readFileSync(path.join(root, 'apps-script', 'OrderSystem.gs'), 'utf8').replace(/\r\n/g, '\n');
const rep = (from, to) => { if (!src.includes(from)) throw new Error('missing: ' + from); src = src.replace(from, to); };
rep('const SHEET_GID = 1306309405;', 'const SHEET_GID = 0; // STAGING test sheet (first tab). Production uses a different gid.');
rep('orderHoursRejection_(items, new Date())', 'orderHoursRejection_(items, stagingNow_())');
rep("      const now = new Date();\n      return json({\n        status: 'success', serverMs", "      const now = stagingNow_();\n      return json({\n        status: 'success', serverMs");
// Least privilege for the test project: only the bound test spreadsheet, and NO Google Drive access (slip upload is stubbed out).
rep("function slipFolder_() {\n  const folders = DriveApp.getFoldersByName(SLIP_FOLDER_NAME);\n  return folders.hasNext() ? folders.next() : DriveApp.createFolder(SLIP_FOLDER_NAME);\n}", "function slipFolder_() {\n  throw new Error('STAGING: slip upload disabled (no Drive access)');\n}");
src = '/** @OnlyCurrentDoc */\n' + src;
const menu = require(path.join(root, 'data', 'menuData.json'));
const trusted = JSON.stringify(buildTrustedStations(menu));
src += `
// ===================== STAGING ONLY (not in production) =====================
function stagingNow_() { // test clock override; unset = real server clock
  const iso = PropertiesService.getScriptProperties().getProperty('STAGING_CLOCK_ISO');
  return iso ? new Date(iso) : new Date();
}
function assertStagingOnly_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (String(PropertiesService.getScriptProperties().getProperty('APP_ENVIRONMENT')) !== 'staging' && !/^STAGING/.test(ss.getName())) throw new Error('Refusing: this is not the STAGING test spreadsheet');
  if (!/^STAGING/.test(ss.getName())) throw new Error('Refusing: spreadsheet name must start with STAGING');
}
function setupStaging() {
  assertStagingOnly_();
  PropertiesService.getScriptProperties().setProperties({
    APP_ENVIRONMENT: 'staging', APP_ENV_ID: 'MANA-INROOM-STAGING-GOOGLE',
    ORDER_HOURS_ENFORCE: 'true', KDS_ACTION_TOKEN: 'staging-' + Utilities.getUuid(),
    TRUSTED_MENU_STATIONS: ${JSON.stringify(trusted)}
  });
  return 'staging properties set';
}
function stagingSelfTest() {
  assertStagingOnly_();
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('APP_ENVIRONMENT') !== 'staging') throw new Error('run setupStaging first');
  const out = []; let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) pass++; else fail++; out.push([c ? 'PASS' : 'FAIL', m]); };
  const sheet = getSheet();
  const rows = () => Math.max(sheet.getLastRow() - 1, 0);
  const clock = (h, m) => props.setProperty('STAGING_CLOCK_ISO', new Date(Date.UTC(2026, 11, 15, h - 7, m, 0)).toISOString());
  const post = o => JSON.parse(doPost({ postData: { contents: JSON.stringify(o) } }).getContent());
  const get = a => JSON.parse(doGet({ parameter: { action: a } }).getContent());
  const L = (id, name, price, q) => ({ id: id, name: name, quantity: q || 1, price: price, note: '', station: 'KITCHEN' });
  const PIZ = L('M034', 'พิซซ่าสโมกแซลมอนร็อกเก็ตบูราต้า-Pizza Smoked Salmon Rocket Burrata', 620);
  const FOOD = L('M009', 'คาลามารี-Crispy Calamari', 189);
  const DRINK = L('M001', 'น้ำแร่มีฟอง Rynn-Rynn Sparkling Water', 60);
  const ord = (id, ls) => post({ room: 'TEST-ROOM', roomNumber: 'TEST-ROOM', name: 'TEST GUEST', phone: '0000000000', payment: 'Cash', price: ls.reduce((s, l) => s + l.price * l.quantity, 0), orderId: id, items: ls });
  const tag = 'g' + Date.now();
  try {
    ensureOrderColumns_(sheet);
    ok(get('whoami').environment === 'staging', 'whoami answers staging');
    clock(20, 59); ok(get('hoursStatus').serverTime === '20:59' && get('hoursStatus').enforced === true, 'hoursStatus reports server clock 20:59, enforced');
    let b = rows(); let r = ord(tag + '-p2059', [PIZ]); ok(r.status === 'success' && rows() === b + 1, '20:59 pizza accepted, +1 row');
    clock(21, 0); b = rows(); r = ord(tag + '-p2100', [PIZ]); ok(r.status === 'error' && r.code === 'closed_items' && rows() === b, '21:00 pizza rejected closed_items, no row');
    r = ord(tag + '-k2100', [FOOD]); ok(r.status === 'success', '21:00 kitchen accepted');
    r = ord(tag + '-d2129', [DRINK]); ok(r.status === 'success', '21:00 drink accepted');
    clock(21, 29); b = rows(); r = ord(tag + '-p2129', [PIZ]); ok(r.code === 'closed_items' && rows() === b, '21:29 pizza rejected');
    clock(21, 30); b = rows(); r = ord(tag + '-k2130', [FOOD]); ok(r.status === 'error' && r.code === 'closed_shop' && rows() === b, '21:30 whole shop closed, no row');
    clock(10, 59); b = rows(); r = ord(tag + '-e1059', [FOOD]); ok(r.code === 'closed_shop' && rows() === b, '10:59 shop closed');
    clock(11, 0); r = ord(tag + '-o1100', [FOOD]); ok(r.status === 'success', '11:00 open');
    clock(21, 0); b = rows(); r = ord(tag + '-mix1', [PIZ, L('M009', FOOD.name, 189, 2), DRINK]);
    ok(r.code === 'closed_items' && r.closedItems.length === 1 && r.closedItems[0].id === 'M034' && rows() === b, 'mixed cart: only pizza listed closed, nothing written');
    r = ord(tag + '-mix2', [L('M009', FOOD.name, 189, 2), DRINK]); ok(r.status === 'success' && rows() === b + 2, 'mixed cart resend without pizza accepted, +2 rows (1 per item line)');
    b = rows(); r = ord(tag + '-mix2', [L('M009', FOOD.name, 189, 2), DRINK]); ok(r.status === 'success' && r.duplicate === true && rows() === b, 'duplicate send of accepted order: duplicate=true, no new row');
    r = ord(tag + '-unk', [L('M999', 'Not on menu', 10)]); ok(r.code === 'unknown_item', 'unknown item rejected');
    const q = get('getOrders'); ok(q.status === 'success' && !JSON.stringify(q).includes('"' + tag + '-p2100"'), 'kitchen queue read-back has no rejected pizza order');
  } catch (err) { ok(false, 'exception: ' + err.message); }
  finally { props.deleteProperty('STAGING_CLOCK_ISO'); }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let rs = ss.getSheetByName('Staging Test Results') || ss.insertSheet('Staging Test Results');
  rs.clear(); rs.getRange(1, 1, out.length + 1, 2).setValues([['result', 'case']].concat(out));
  rs.getRange(out.length + 3, 1, 1, 2).setValues([['TOTAL', pass + ' passed / ' + fail + ' failed']]);
  return pass + ' passed / ' + fail + ' failed';
}
`;
fs.writeFileSync(path.join(__dirname, 'OrderSystem.staging.gs'), src);
console.log('built', src.length);
