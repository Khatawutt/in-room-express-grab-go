// Node unit test for mana-booking/backend/WebApp.gs (Ratchayothin KDS sync + slip upload + live status)
const assert = require('assert');
const fs = require('fs');
const path = require('path');

class SimRange {
  constructor(sheet, r, c, nr, nc) { this.sheet = sheet; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
  setNumberFormat() { return this; }
  getDataValidation() { return this.sheet.validations && this.sheet.validations[this.c - 1] || null; }
  getDisplayValues() { return this.getValues().map(row => row.map(v => v == null ? '' : String(v))); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = [];
      for (let j = 0; j < this.nc; j++) {
        const sr = this.r - 1 + i, sc = this.c - 1 + j;
        row.push((this.sheet.rows[sr] && this.sheet.rows[sr][sc] !== undefined) ? this.sheet.rows[sr][sc] : '');
      }
      out.push(row);
    }
    return out;
  }
  setValue(v) {
    while (this.sheet.rows.length < this.r) this.sheet.rows.push([]);
    while (this.sheet.rows[this.r - 1].length < this.c) this.sheet.rows[this.r - 1].push('');
    this.sheet.rows[this.r - 1][this.c - 1] = v;
    return this;
  }
  setValues(vs) {
    for (let i = 0; i < vs.length; i++) {
      while (this.sheet.rows.length < this.r + i) this.sheet.rows.push([]);
      for (let j = 0; j < vs[i].length; j++) this.sheet.rows[this.r - 1 + i][this.c - 1 + j] = vs[i][j];
    }
    return this;
  }
}

class SimSheet {
  constructor(cols, headers, validations) {
    this.rows = [headers ? headers.slice() : new Array(cols).fill('H')];
    this.validations = validations || {};
  }
  getLastRow() { return this.rows.length; }
  getLastColumn() { return this.rows[0] ? this.rows[0].length : 0; }
  getMaxRows() { return Math.max(this.rows.length + 10, 50); }
  insertRowsAfter() { return this; }
  getRange(r, c, nr = 1, nc = 1) { return new SimRange(this, r, c, nr, nc); }
}

const ratchSheet = new SimSheet(21);
const gardenSheet = new SimSheet(18);
const sheetsById = { 'RT-ID': ratchSheet, 'GD-ID': gardenSheet };
const fetchLog = [];
const driveFiles = [];

global.WEB_MENU_RATCH = [
  { id: 'c1', th: 'พิซซ่า', en: 'Pizza', type: 'food', items: [['P1', 'พิซซ่ามาร์เกริต้า', 'Margherita Pizza', '', 390]] },
  { id: 'c2', th: 'เครื่องดื่ม', en: 'Drinks', type: 'drink', items: [['D1', 'มัทฉะลาเต้', 'Matcha Latte', '', 120]] }
];
global.WEB_MENU_GARDEN = [
  { id: 'g1', th: 'อาหาร', en: 'Food', type: 'food', items: [['G1', 'ส้มตำ', 'Somtum', '', 150]] }
];
global.SpreadsheetApp = {
  openById: id => ({ getSheetByName: () => sheetsById[id] }),
  flush: () => {}
};
global.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
global.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {} }) };
global.Logger = { log: () => {} };
global.PropertiesService = {
  getScriptProperties: () => ({
    getProperty: key => ({
      RT_SHEET_ID: 'RT-ID',
      GARDEN_SHEET_ID: 'GD-ID',
      KDS_ORDER_API_URL: 'https://kds.example/exec',
      BOOKING_SYNC_TOKEN: 'sync-secret'
    })[key] || null
  })
};
global.DriveApp = {
  getFoldersByName: () => ({ hasNext: () => false }),
  createFolder: () => ({
    createFile: blob => {
      driveFiles.push(blob);
      return { getUrl: () => 'https://drive.google.com/file/d/' + blob.name + '/view' };
    }
  })
};
global.Utilities = {
  formatDate: (d, tz, fmt) => {
    const bkk = new Date(d.getTime() + 7 * 3600000);
    const y = bkk.getUTCFullYear(), m = bkk.getUTCMonth() + 1, day = bkk.getUTCDate();
    const hh = bkk.getUTCHours(), mm = bkk.getUTCMinutes();
    if (fmt === 'yyyy-MM-dd') return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (fmt === 'd/M/yyyy') return `${day}/${m}/${y}`;
    if (fmt === 'yyMMdd') return `${String(y).slice(2)}${String(m).padStart(2, '0')}${String(day).padStart(2, '0')}`;
    if (fmt === 'H') return String(hh);
    if (fmt === 'm') return String(mm);
    return bkk.toISOString();
  },
  base64Decode: s => Buffer.from(s, 'base64'),
  newBlob: (bytes, mime, name) => ({ bytes, mime, name })
};
global.UrlFetchApp = {
  fetch: (url, opts) => {
    fetchLog.push({ url, opts });
    if (String(url).includes('action=getOrderStatus')) {
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ status: 'success', order: { status: 'Preparing', queueNo: 'R-001', assignedTable: 'T05' } }) };
    }
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ status: 'success' }) };
  }
};
global.ContentService = {
  createTextOutput: s => ({ getContent: () => s, setMimeType() { return this; } }),
  MimeType: { JSON: 'application/json' }
};

eval(fs.readFileSync(path.join(__dirname, 'backend', 'WebApp.gs'), 'utf8'));

const tomorrowIso = Utilities.formatDate(new Date(Date.now() + 86400000), 'Asia/Bangkok', 'yyyy-MM-dd');

// 1. Mana Garden booking must NOT sync to Ratchayothin KDS
const gdRes = webSubmitBooking({
  branch: 'garden', name: 'คุณการ์เด้น', phone: '0811111111',
  iso: tomorrowIso, slot: '17:00 - 19:00', guests: 2, zone: 'MANA', preorder: false
});
assert.strictEqual(gdRes.ok, true, 'Garden booking succeeds');
assert.strictEqual(fetchLog.length, 0, 'Garden booking is NOT routed to Ratchayothin KDS');

// 2. Ratchayothin table-only booking MUST sync to KDS
const rtTable = webSubmitBooking({
  branch: 'ratch', name: 'คุณรัชดา', phone: '0822222222',
  iso: tomorrowIso, slot: '19:00 - 21:00', guests: 4, preorder: false
});
assert.strictEqual(rtTable.ok, true, 'Ratchayothin table-only booking succeeds');
assert.strictEqual(fetchLog.length, 1, 'Ratchayothin table-only booking syncs to KDS');
const sync1 = JSON.parse(fetchLog[0].opts.payload);
assert.strictEqual(sync1.action, 'createReservationOrder');
assert.strictEqual(sync1.branch, 'ratch');
assert.strictEqual(sync1.bookingCode, rtTable.code);
assert.strictEqual(sync1.preorder, false);

// 3. Ratchayothin pre-order with deposit slip saves slip to Drive & passes slipUrl + stations to KDS
const fakeSlip = Buffer.from('jpeg-data').toString('base64');
const rtPre = webSubmitBooking({
  branch: 'ratch', name: 'คุณสมชาย', phone: '0833333333',
  iso: tomorrowIso, slot: '17:00 - 19:00', guests: 4, preorder: true,
  cart: { P1: 1, D1: 2 }, amount: 500, reference: '', confirm: true,
  slip: { data: fakeSlip, mime: 'image/jpeg' }
});
assert.strictEqual(rtPre.ok, true, 'Ratchayothin pre-order with slip succeeds even when ref is auto-filled');
assert.strictEqual(rtPre.slipSaved, true, 'summary reports slip saved');
assert.strictEqual(driveFiles.length, 1, 'slip saved to Drive');
const sync2 = JSON.parse(fetchLog[1].opts.payload);
assert(sync2.slipUrl.includes('drive.google.com/file/d/' + rtPre.code + '.jpg'), 'KDS sync receives Drive slip URL');
assert.strictEqual(sync2.items.find(i => i.id === 'P1').station, 'PIZZA', 'Pizza item tagged PIZZA station');
assert.strictEqual(sync2.items.find(i => i.id === 'D1').station, 'BAR', 'Drink item tagged BAR station');

// 4. KDS decision callback updates Master Database status + queue note
const badCb = webHandleKdsDecision_({ syncToken: 'wrong', code: rtPre.code, decision: 'confirmed' });
assert.strictEqual(badCb.ok, false, 'wrong syncToken rejected');
const goodCb = webHandleKdsDecision_({ syncToken: 'sync-secret', code: rtPre.code, decision: 'confirmed', queueNo: 'R-001', assignedTable: 'T05' });
assert.strictEqual(goodCb.ok, true, 'KDS confirmation updates Master Database');
assert.strictEqual(ratchSheet.rows[2][15], 'ยืนยันแล้ว', 'status column set to ยืนยันแล้ว');
assert(String(ratchSheet.rows[2][16]).includes('R-001') && String(ratchSheet.rows[2][16]).includes('T05'), 'queue & table recorded');

// 5. Public bookingStatus returns queueNo and assignedTable without leaking PII
const statusRes = webGetBookingStatus_('ratch', rtPre.code);
assert.strictEqual(statusRes.ok, true);
assert.strictEqual(statusRes.queueNo, 'R-001');
assert.strictEqual(statusRes.assignedTable, 'T05');
assert.strictEqual(statusRes.phone, undefined, 'no phone leaked');

// 6. Real 25-column production Master Database layout + strict Data Validation dropdowns
const makeListValidation = (items) => ({
  getCriteriaType: () => 'VALUE_IN_LIST',
  getCriteriaValues: () => [items, true],
  getAllowInvalid: () => false
});
const prod25Headers = [
  'เวลาที่จอง', 'รหัสจอง', 'เลขคิว', 'สาขา', 'ช่องทางการจอง', 'พนักงานที่รับ', 'วันที่', 'รอบเวลา',
  'โซนที่นั่ง', 'ชื่อ', 'เบอร์โทร', 'LINE ID', 'จำนวนท่าน', 'โต๊ะที่ใช้', 'ความต้องการพิเศษ', 'สั่งล่วงหน้า',
  'สถานะการมัดจำ', 'จำนวนเงินมัดจำ (บาท)', 'อ้างอิงการโอน', 'สถานะการจอง', 'หมายเลขโต๊ะ', 'บันทึกของพนักงาน',
  'ผู้ลงข้อมูล', 'ยอดอาหารรวม (บาท)', 'รายการอาหารที่สั่ง'
];
const prod25Sheet = new SimSheet(25, prod25Headers, {
  3: makeListValidation(['รัชโยธิน', 'การ์เด้น']),
  4: makeListValidation(['เว็บไซต์', 'LINE', 'โทรศัพท์']),
  15: makeListValidation(['สั่งอาหารล่วงหน้า', 'ไม่ได้สั่ง']),
  16: makeListValidation(['ไม่ต้องมัดจำ', 'รอตรวจสอบสลิป', 'มัดจำแล้ว']),
  19: makeListValidation(['รอยืนยัน', 'ยืนยันแล้ว', 'ยกเลิก'])
});
sheetsById['RT-ID'] = prod25Sheet;

const rt25 = webSubmitBooking({
  branch: 'ratch', name: 'คุณลูกค้าทดสอบ', phone: '0891234567',
  iso: tomorrowIso, slot: '17:00 - 19:00', guests: 2,
  special: 'เอาโต๊ะปกติได้เลย แค่มากินข้าวกันเฉยๆ เวลาประมาณ 18.00-19.00',
  preorder: false
});
assert.strictEqual(rt25.ok, true, '25-col table-only booking succeeds cleanly');
const written25 = prod25Sheet.rows[1];
assert.strictEqual(written25.length, 25, 'writes all 25 columns');
assert.strictEqual(written25[1], rt25.code, 'col B (1) gets booking code RT-..., NOT เว็บ Web');
assert.strictEqual(written25[3], 'รัชโยธิน', 'col D (3) fits strict branch dropdown automatically');
assert.strictEqual(written25[4], 'เว็บไซต์', 'col E (4) fits strict channel dropdown automatically');
assert.strictEqual(written25[7], '17:00 - 19:00', 'col H (7) gets time slot');
assert.strictEqual(written25[9], 'คุณลูกค้าทดสอบ', 'col J (9) gets guest name');
assert.strictEqual(written25[10], '0891234567', 'col K (10) gets phone with leading zero');
assert.strictEqual(written25[12], 2, 'col M (12) gets guests count');
assert.strictEqual(written25[13], 1, 'col N (13) gets tables count');
assert.strictEqual(written25[15], 'ไม่ได้สั่ง', 'col P (15) fits strict preorder dropdown');
assert.strictEqual(written25[19], 'รอยืนยัน', 'col T (19) gets status รอยืนยัน');

// Availability now accurately counts bookings from 25-column Master Database!
const av25 = webGetAvailability('ratch', tomorrowIso, 2);
const slot17 = av25.slots.find(s => s.slot === '17:00 - 19:00');
assert.strictEqual(slot17.zones[0].used, 1, '25-col availability accurately counts 1 used table');

// KDS decision callback on 25-column sheet writes queueNo->col 2, status->col 19, tableNo->col 20, kdsNote->col 21
const cb25 = webHandleKdsDecision_({ syncToken: 'sync-secret', code: rt25.code, decision: 'confirmed', queueNo: 'R-003', assignedTable: 'T12' });
assert.strictEqual(cb25.ok, true, 'KDS decision callback works on 25-col sheet');
assert.strictEqual(prod25Sheet.rows[1][2], 'R-003', 'writes queueNo to col C (2)');
assert.strictEqual(prod25Sheet.rows[1][19], 'ยืนยันแล้ว', 'writes status to col T (19)');
assert.strictEqual(prod25Sheet.rows[1][20], 'T12', 'writes tableNo to col U (20)');
assert(String(prod25Sheet.rows[1][21]).includes('R-003'), 'writes staff note to col V (21)');

const st25 = webGetBookingStatus_('ratch', rt25.code);
assert.strictEqual(st25.sheetStatus, 'ยืนยันแล้ว', 'bookingStatus finds code in col B (1) and reads col T (19)');

console.log('Booking KDS sync tests passed');
