// Shared In-Room Dining order endpoint for the ordering app and restaurant KDS.
// Deploy as a new version of the existing Apps Script web app.

const SHEET_GID = 1306309405;
const HEADERS = [
  'Timestamp', 'เวลา', 'Room', 'ชื่อ', 'Phone', 'Menu Details', 'จำนวน',
  'Price', 'Status', 'Payment', 'Order ID', 'Cancel Reason', 'Slip', 'Printed', 'Station',
  'Subtotal', 'Service Charge', 'VAT',
  'Source', 'Queue No', 'Scheduled For', 'Booking Meta', 'Accepted At'
];
const VALID_STATIONS = ['KITCHEN', 'PIZZA', 'BAR'];
const VALID_PRINT_ROUTES = ['KITCHEN', 'PIZZA', 'BAR', 'RECEIPT'];
// แยกแผ่นงาน (Tab) ตามช่องทางออเดอร์อย่างชัดเจน และรองรับเพิ่มช่องทางในอนาคตผ่าน ORDER_SOURCE_REGISTRY หรือ Script Property EXTRA_ORDER_SOURCES_JSON
const EXTRA_ORDER_SOURCES_PROPERTY = 'EXTRA_ORDER_SOURCES_JSON';
const ORDER_SOURCE_REGISTRY = {
  HOTEL: {
    source: 'HOTEL',
    queuePrefix: 'H',
    sheetName: 'Orders',
    sheetGid: SHEET_GID,
    label: 'In-Room Dining (Hotel)'
  },
  RESERVATION: {
    source: 'RESERVATION',
    queuePrefix: 'R',
    sheetName: 'Reservation Queue',
    sheetGid: null,
    label: 'จองคิว / จองโต๊ะ'
  },
  COOKIE: {
    source: 'COOKIE',
    queuePrefix: 'C',
    sheetName: 'Cookie Orders',
    sheetGid: null,
    label: 'Cookie Orders'
  }
};
const VALID_SOURCES = ['HOTEL', 'RESERVATION', 'COOKIE'];
const QUEUE_PREFIX_BY_SOURCE = { HOTEL: 'H', RESERVATION: 'R', COOKIE: 'C' };
const ORDER_WORKFLOW_STATUSES = ['Pending', 'Scheduled', 'Preparing', 'Ready', 'Completed', 'Cancelled'];
// สลิปโอนเงินเก็บใน Google Drive ของเจ้าของสคริปต์ (ไฟล์ส่วนตัว ไม่แชร์สาธารณะ)
const SLIP_FOLDER_NAME = 'MANA In-Room Slips';
const SLIP_MAX_BYTES = 5 * 1024 * 1024;
const SLIP_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const CANCEL_REASON_OPTIONS = ['เกินกำหนดเวลาชำระเงิน'];
const SUPERVISOR_CANCEL_REASON_OPTIONS = [
  'สลิปไม่ถูกต้อง / ยอดเงินไม่ตรง',
  'โต๊ะเต็ม / ไม่สามารถรับคิวได้',
  'วัตถุดิบ / เมนูหมด',
  'ลูกค้าโอนเงินหลังร้านปิด (รอคืนเงิน/จัดส่งรอบถัดไป)',
  'ลูกค้าขอยกเลิกเอง',
  'ไม่สามารถติดต่อลูกค้าได้',
  'เกินกำหนดเวลาชำระเงิน',
  'อื่นๆ'
];
const PAYMENT_TIMEOUT_MS = 60 * 60 * 1000;
const DAILY_SALES_TIMEZONE = 'Asia/Bangkok';
const ORDERING_HOURS_OPEN_MIN = 11 * 60;
const ORDERING_HOURS_CLOSE_MIN = 21 * 60;
const ORDERING_HOURS_GRACE_MIN = 0; // no grace after the daily 21:00 cutoff
const DAILY_CLOSING_SHEET_NAME = 'Daily Sales Closing';
const DAILY_CLOSING_HEADERS = [
  'Date', 'Closed At', 'Completed Orders', 'Sales Total',
  'Payment Totals JSON', 'Pending Orders', 'Cancelled Orders', 'Orders Missing Price',
  'Subtotal Total', 'Service Charge Total', 'VAT Total'
];
const MONTHLY_CLOSING_SHEET_NAME = 'Monthly Sales Closing';
const MONTHLY_CLOSING_HEADERS = [
  'Month', 'Closed At', 'Completed Orders', 'Sales Total',
  'Payment Totals JSON', 'Pending Orders', 'Cancelled Orders', 'Orders Missing Price',
  'Subtotal Total', 'Service Charge Total', 'VAT Total', 'Daily Breakdown JSON'
];
const KDS_ITEM_CANCEL_REASON = 'ลูกค้าไม่เอาแล้ว';
const KDS_ITEM_UNAVAILABLE_REASON = 'เมนูไม่พร้อมจำหน่าย (แก้ไขออเดอร์)';
const KDS_ACTION_TOKEN_PROPERTY = 'KDS_ACTION_TOKEN';
const SUPERVISOR_CANCEL_CODE_PROPERTY = 'SUPERVISOR_CANCEL_CODE';
const BOOKING_SYNC_TOKEN_PROPERTY = 'BOOKING_SYNC_TOKEN';
const BOOKING_API_URL_PROPERTY = 'BOOKING_API_URL';
// ชีตคิวจองโต๊ะสาขารัชโยธิน (mana-booking.vercel.app → Master Database)
const RESERVATION_SHEET_ID_DEFAULT = '1T-gB3TEeho61NTtK35bBNTmsML5DL8dm7s956yqu1n8';
const RESERVATION_SHEET_GID_DEFAULT = 0;
const RESERVATION_SHEET_ID_PROPERTY = 'RESERVATION_SHEET_ID';
const RESERVATION_SHEET_GID_PROPERTY = 'RESERVATION_SHEET_GID';
const RESERVATION_SYNC_CACHE_KEY = 'mana_rsv_sheet_sync_v1';
const RESERVATION_SYNC_INTERVAL_SEC = 15;
const ORDER_LOCK_WAIT_MS = 20000;
// ปุ่มเปิด/ปิดรับ Hotel Order บน KDS — เก็บที่นี่ที่เดียว ทุกจอ KDS และเว็บแขกอ่านจากค่าเดียวกัน
// ปิดแล้วไม่เปิดเอง ต้องมี Supervisor/BOM กดเปิดเท่านั้น
const HOTEL_INTAKE_PROPERTY = 'HOTEL_INTAKE_JSON';
const HOTEL_INTAKE_CACHE_KEY = 'mana_hotel_intake_v1';
const HOTEL_INTAKE_CACHE_SEC = 60;
const HOTEL_INTAKE_GRACE_MS = 10 * 60 * 1000;
const HOTEL_INTAKE_REASON_OPTIONS = [
  'ครัวแน่น / ออเดอร์ล้น',
  'วัตถุดิบ / เมนูหมด',
  'พนักงานไม่พอ',
  'อุปกรณ์ครัวขัดข้อง',
  'อื่นๆ'
];
const HOTEL_INTAKE_LOG_SHEET_NAME = 'Hotel Intake Log';
const HOTEL_INTAKE_LOG_HEADERS = ['Timestamp', 'Action', 'Reason', 'By', 'Screen'];
const AFTER_HOURS_SLIPS_SHEET_NAME = 'After-Hours Paid Slips';
const AFTER_HOURS_SLIPS_HEADERS = [
  'Timestamp', 'Report ID', 'Room', 'Name', 'Phone', 'Items', 'Amount',
  'Slip', 'Note', 'Status', 'Resolved At', 'Resolved By', 'Resolution'
];
const ORDER_MENU_UNAVAILABLE_PROPERTY = 'MENU_UNAVAILABLE_JSON';
const ORDER_MENU_UNAVAILABLE_CACHE_KEY = 'mana_menu_unavailable_v1';
const ORDER_MENU_UNAVAILABLE_CACHE_SEC = 60;

// ===== กฎการคำนวณราคา (ประเทศไทย) — ราคาเมนูเป็นราคา ++ =====
// subtotal → service_charge = subtotal × 10% → vat = (subtotal + service_charge) × 7% → total
// คิดเป็นสตางค์ (จำนวนเต็ม) ห้ามใช้ float กับเงิน ปัดครึ่งขึ้น 2 ตำแหน่งที่ Service Charge และ VAT
// ต้องให้ผลตรงกับ js/pricing.js ทุกตัวเลข (มีเทสเทียบใน test_pricing.js)
const SERVICE_CHARGE_PERCENT = 10;
const VAT_PERCENT = 7;
// ช่วงยกเว้น Service Charge (วันตามเวลาไทย รวมวันแรกและวันสุดท้าย) — ต้องตรงกับ js/pricing.js
const SERVICE_CHARGE_WAIVERS = [
  { from: '2026-12-09', until: '2027-01-31' }
];

function serviceChargePercentAt_(date) {
  const key = Utilities.formatDate(date || new Date(), DAILY_SALES_TIMEZONE, 'yyyy-MM-dd');
  const waived = SERVICE_CHARGE_WAIVERS.some(w => key >= w.from && key <= w.until);
  return waived ? 0 : SERVICE_CHARGE_PERCENT;
}

function toSatang_(value) {
  if (value == null || value === '') return null;
  const text = String(value).replace(/,/g, '').replace(/[^\d.-]/g, '');
  const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec(text);
  if (!match || (!match[2] && !match[3])) return null;
  const fraction = (match[3] || '').concat('000').slice(0, 3);
  let satang = Number(match[2] || '0') * 100 + Number(fraction.slice(0, 2));
  if (Number(fraction[2]) >= 5) satang += 1;
  return match[1] ? -satang : satang;
}

function divRoundHalfUp_(numerator, denominator) {
  return Math.floor((numerator * 2 + denominator) / (denominator * 2));
}

function pricingBreakdown_(subtotalSatang, serviceChargePercent) {
  const scPercent = serviceChargePercent == null ? SERVICE_CHARGE_PERCENT : serviceChargePercent;
  const subtotal = Math.max(0, Math.round(subtotalSatang || 0));
  const serviceCharge = divRoundHalfUp_(subtotal * scPercent, 100);
  const vat = divRoundHalfUp_((subtotal + serviceCharge) * VAT_PERCENT, 100);
  return {
    subtotal: subtotal, serviceCharge: serviceCharge, serviceChargePercent: scPercent,
    vat: vat, total: subtotal + serviceCharge + vat
  };
}

// ถอดกลับจากยอดรวม: subtotal = total ÷ 1.177 (ช่วงยกเว้นค่าบริการ ÷ 1.07) แล้ว VAT = ส่วนที่เหลือ
// ให้ 3 ช่องรวมกันเท่ายอดที่ลูกค้าจ่ายพอดี
function pricingFromTotal_(totalSatang, serviceChargePercent) {
  const scPercent = serviceChargePercent == null ? SERVICE_CHARGE_PERCENT : serviceChargePercent;
  const subtotal = divRoundHalfUp_(totalSatang * 10000, (100 + scPercent) * (100 + VAT_PERCENT));
  const serviceCharge = divRoundHalfUp_(subtotal * scPercent, 100);
  return {
    subtotal: subtotal, serviceCharge: serviceCharge, serviceChargePercent: scPercent,
    vat: totalSatang - subtotal - serviceCharge, total: totalSatang
  };
}

function itemsSubtotalSatang_(items) {
  if (!Array.isArray(items) || !items.length) return null;
  let subtotal = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i] || {};
    const unit = toSatang_(item.price);
    const quantity = Number(item.quantity == null ? item.qty : item.quantity);
    if (unit == null || unit < 0 || !Number.isInteger(quantity) || quantity < 1) return null;
    subtotal += unit * quantity;
  }
  return subtotal;
}

// แยกยอดที่ลูกค้าจ่ายเป็น ค่าอาหาร / Service Charge / VAT (สตางค์) — เซิร์ฟเวอร์คำนวณเองเสมอ ไม่เชื่อตัวเลขจากหน้าเว็บ
// mode: 'plus' = ราคา ++ ตามอัตรา SC ของวันนั้น, 'plus-other-rate' = ตรงกับอีกอัตรา (เช่นหน้าเว็บค้างข้ามเที่ยงคืนวันเริ่ม/หมดช่วงยกเว้น),
// 'legacy' = หน้าเว็บเวอร์ชันเก่าคิดแค่ราคาเมนู (ไม่มี SC/VAT), 'derived' = ถอดจากยอดรวม
function orderBill_(data, atDate) {
  const paid = toSatang_(data && data.price);
  const subtotal = itemsSubtotalSatang_(data && data.items);
  const scheduled = serviceChargePercentAt_(atDate || new Date());
  if (subtotal != null) {
    const bill = pricingBreakdown_(subtotal, scheduled);
    if (paid == null || Math.abs(paid - bill.total) <= 1) { bill.mode = 'plus'; return bill; }
    const other = pricingBreakdown_(subtotal, scheduled === 0 ? SERVICE_CHARGE_PERCENT : 0);
    if (Math.abs(paid - other.total) <= 1) { other.mode = 'plus-other-rate'; return other; }
    if (Math.abs(paid - subtotal) <= 1) {
      return { subtotal: paid, serviceCharge: 0, serviceChargePercent: 0, vat: 0, total: paid, mode: 'legacy' };
    }
  }
  if (paid == null || paid < 0) return null;
  const derived = pricingFromTotal_(paid, scheduled);
  derived.mode = 'derived';
  return derived;
}

function satangToBaht_(satang) {
  return satang / 100;
}

function getSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheets().find(s => s.getSheetId() === SHEET_GID);
  if (!sheet) throw new Error('Orders sheet gid ' + SHEET_GID + ' was not found');
  return sheet;
}

// คืนทะเบียนช่องทางทั้งหมด (รวมช่องทางใหม่ในอนาคตที่ตั้งใน Script Property EXTRA_ORDER_SOURCES_JSON)
function getOrderSourceRegistry_() {
  const reg = {};
  Object.keys(ORDER_SOURCE_REGISTRY).forEach(key => {
    reg[key] = Object.assign({}, ORDER_SOURCE_REGISTRY[key]);
  });
  try {
    if (typeof PropertiesService !== 'undefined') {
      const raw = PropertiesService.getScriptProperties().getProperty(EXTRA_ORDER_SOURCES_PROPERTY);
      if (raw) {
        const extra = JSON.parse(raw);
        if (extra && typeof extra === 'object') {
          Object.keys(extra).forEach(k => {
            const code = String(k || '').trim().toUpperCase();
            const item = extra[k];
            if (!/^[A-Z0-9_]{2,24}$/.test(code) || !item || typeof item !== 'object') return;
            const sheetName = String(item.sheetName || '').trim();
            if (!sheetName) return;
            const prefix = String(item.queuePrefix || code.charAt(0)).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'X';
            reg[code] = {
              source: code,
              queuePrefix: prefix,
              sheetName: sheetName,
              sheetGid: item.sheetGid != null ? Number(item.sheetGid) : null,
              label: String(item.label || sheetName).trim()
            };
          });
        }
      }
    }
  } catch (error) {
    console.error('Invalid EXTRA_ORDER_SOURCES_JSON: ' + error.message);
  }
  return reg;
}

// คืนแผ่นงานของแต่ละช่องทาง (Orders = โรงแรม, Reservation Queue = จองคิว, Cookie Orders = คุกกี้, และแผ่นงานอนาคต)
function getSourceSheet_(source, createIfMissing, fallbackSheet) {
  const reg = getOrderSourceRegistry_();
  const norm = normalizeSource_(source);
  const cfg = reg[norm] || reg.HOTEL;
  if (norm === 'HOTEL') {
    const hotelSheet = fallbackSheet || getSheet();
    if (createIfMissing && hotelSheet) ensureOrderColumns_(hotelSheet);
    return hotelSheet;
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return fallbackSheet || null;
  let tab = cfg.sheetGid != null ? ss.getSheets().find(s => s.getSheetId() === cfg.sheetGid) : null;
  if (!tab && typeof ss.getSheetByName === 'function') tab = ss.getSheetByName(cfg.sheetName);
  if (!tab && createIfMissing && typeof ss.insertSheet === 'function') {
    tab = ss.insertSheet(cfg.sheetName);
  }
  if (tab && createIfMissing) ensureOrderColumns_(tab);
  return tab || null;
}

// คืนรายการแผ่นงานออเดอร์ทุกแท็บที่มีอยู่ใน Spreadsheet (เรียงจาก Orders → Reservation Queue → Cookie Orders → แผ่นงานอื่นๆ)
function getAllOrderSheets_(primarySheet) {
  const sheets = [];
  const seen = Object.create(null);
  const addSheet = (s, sourceHint) => {
    if (!s || !isGridSheet_(s)) return;
    const key = String(typeof s.getSheetId === 'function' ? s.getSheetId() : '') + '|' + String(typeof s.getName === 'function' ? s.getName() : '');
    if (seen[key]) return;
    seen[key] = true;
    sheets.push({ sheet: s, defaultSource: sourceHint || 'HOTEL' });
  };
  if (primarySheet) {
    addSheet(primarySheet, 'HOTEL');
  } else {
    try { addSheet(getSheet(), 'HOTEL'); } catch (e) { /* ignore if not available */ }
  }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (ss) {
      const reg = getOrderSourceRegistry_();
      Object.keys(reg).forEach(code => {
        if (code === 'HOTEL') return;
        const cfg = reg[code];
        const tab = (cfg.sheetGid != null ? ss.getSheets().find(s => s.getSheetId() === cfg.sheetGid) : null)
          || (typeof ss.getSheetByName === 'function' ? ss.getSheetByName(cfg.sheetName) : null);
        if (tab) addSheet(tab, code);
      });
    }
  } catch (e) { /* ignore */ }
  return sheets;
}

function listChannelsInfo_() {
  const reg = getOrderSourceRegistry_();
  const ss = typeof SpreadsheetApp !== 'undefined' ? SpreadsheetApp.getActiveSpreadsheet() : null;
  return Object.keys(reg).map(code => {
    const cfg = reg[code];
    let tab = null;
    if (ss) {
      if (code === 'HOTEL') tab = ss.getSheets().find(s => s.getSheetId() === SHEET_GID) || null;
      else tab = (cfg.sheetGid != null ? ss.getSheets().find(s => s.getSheetId() === cfg.sheetGid) : null)
        || (typeof ss.getSheetByName === 'function' ? ss.getSheetByName(cfg.sheetName) : null);
    }
    return {
      source: code,
      queuePrefix: cfg.queuePrefix,
      sheetName: cfg.sheetName,
      label: cfg.label,
      exists: !!tab,
      sheetGid: tab && typeof tab.getSheetId === 'function' ? tab.getSheetId() : cfg.sheetGid
    };
  });
}

// ย้ายแถวที่เคยปนอยู่ในชีต Orders (เช่น จอง RT-261221-002 หรือ Cookie) ไปยังแผ่นงานของช่องทางนั้นอย่างปลอดภัย
function migrateMisplacedChannelRows_(ordersSheet) {
  const sheet = ordersSheet || getSheet();
  if (!sheet || sheet.getLastRow() < 2) return { moved: 0, movedBySource: {} };
  ensureOrderColumns_(sheet);
  const range = sheet.getDataRange();
  const values = range.getValues();
  const display = range.getDisplayValues();
  const map = mapHeaders_(display[0] || []);
  const reg = getOrderSourceRegistry_();

  const toMove = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const disp = display[i];
    if (!String(disp[map.menu] || '').trim()) continue;
    const rawSource = map.source != null ? String(row[map.source] || '').trim().toUpperCase() : '';
    const room = map.room != null ? String(disp[map.room] || '').trim() : '';
    const orderId = map.orderId != null ? String(disp[map.orderId] || '').trim() : '';
    let targetSource = rawSource && reg[rawSource] ? rawSource : 'HOTEL';
    if (targetSource === 'HOTEL' && (/^จอง\s+/i.test(room) || /^(?:RT|RSV)-/i.test(orderId))) {
      targetSource = 'RESERVATION';
    }
    if (targetSource === 'HOTEL') continue;
    toMove.push({ rowIndex: i + 1, targetSource: targetSource, values: row, display: disp });
  }
  if (!toMove.length) return { moved: 0, movedBySource: {} };

  const movedBySource = {};
  const bySource = Object.create(null);
  toMove.forEach(item => {
    if (!bySource[item.targetSource]) bySource[item.targetSource] = [];
    bySource[item.targetSource].push(item);
  });

  const movedRowIndexes = [];
  Object.keys(bySource).forEach(src => {
    const targetSheet = getSourceSheet_(src, true);
    if (!targetSheet || targetSheet === sheet) return;
    const tMap = headerMap_(targetSheet);
    const tWidth = Math.max(targetSheet.getLastColumn(), HEADERS.length);
    const existingRows = targetSheet.getLastRow() >= 2 ? targetSheet.getDataRange().getValues() : [HEADERS];
    const existingIds = Object.create(null);
    if (tMap.orderId != null) {
      for (let r = 1; r < existingRows.length; r++) {
        const id = String(existingRows[r][tMap.orderId] || '').trim();
        if (id) existingIds[id] = true;
      }
    }

    const rowsToAppend = [];
    bySource[src].forEach(entry => {
      const id = map.orderId != null ? String(entry.display[map.orderId] || '').trim() : '';
      movedRowIndexes.push(entry.rowIndex);
      if (id && existingIds[id]) return;
      const outRow = new Array(tWidth).fill('');
      Object.keys(tMap).forEach(key => {
        if (map[key] != null) {
          outRow[tMap[key]] = key === 'phone' ? String(entry.display[map[key]] || '') : entry.values[map[key]];
        }
      });
      if (tMap.source != null) outRow[tMap.source] = src;
      rowsToAppend.push(outRow);
    });

    if (rowsToAppend.length) {
      const firstRow = targetSheet.getLastRow() + 1;
      const maxRows = targetSheet.getMaxRows();
      const extraRows = firstRow + rowsToAppend.length - 1 - maxRows;
      if (extraRows > 0) targetSheet.insertRowsAfter(maxRows, extraRows);
      const writeRange = targetSheet.getRange(firstRow, 1, rowsToAppend.length, tWidth);
      if (tMap.phone != null) {
        const phoneRange = targetSheet.getRange(firstRow, tMap.phone + 1, rowsToAppend.length, 1);
        if (typeof phoneRange.setNumberFormat === 'function') phoneRange.setNumberFormat('@');
      }
      writeRange.setValues(rowsToAppend);
      movedBySource[src] = (movedBySource[src] || 0) + rowsToAppend.length;
    }
  });

  // ลบแถวที่ย้ายแล้วออกจาก Orders จากล่างขึ้นบน (เพื่อไม่ให้เลขแถวเลื่อน)
  if (typeof sheet.deleteRow === 'function') {
    movedRowIndexes.sort((a, b) => b - a).forEach(r => sheet.deleteRow(r));
  }
  return { moved: movedRowIndexes.length, movedBySource: movedBySource };
}

// รันฟังก์ชันนี้ 1 ครั้งจาก Apps Script Editor เพื่อสร้างแผ่นงานแยก (Reservation Queue, Cookie Orders) และย้ายคิวจองที่ค้างอยู่ใน Orders ไปยัง Reservation Queue
function setupChannelSheets() {
  const ordersSheet = getSheet();
  ensureOrderColumns_(ordersSheet);
  const reg = getOrderSourceRegistry_();
  const created = [];
  Object.keys(reg).forEach(code => {
    const tab = getSourceSheet_(code, true, ordersSheet);
    if (tab) created.push({ source: code, sheetName: tab.getName(), sheetGid: tab.getSheetId(), queuePrefix: reg[code].queuePrefix });
  });
  const migrated = migrateMisplacedChannelRows_(ordersSheet);
  SpreadsheetApp.flush();
  const summary = { status: 'success', channels: created, migrated: migrated };
  console.log('Channel sheets setup complete: ' + JSON.stringify(summary));
  return summary;
}

function getDailySalesClosingSheet_(create) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(DAILY_CLOSING_SHEET_NAME);
  if (!sheet && create) {
    sheet = ss.insertSheet(DAILY_CLOSING_SHEET_NAME);
  }
  if (create && sheet) {
    const width = Math.max(sheet.getLastColumn(), 1);
    const current = sheet.getLastRow() === 0 ? [] : sheet.getRange(1, 1, 1, width).getDisplayValues()[0];
    if (DAILY_CLOSING_HEADERS.some((label, i) => current[i] !== label)) {
      sheet.getRange(1, 1, 1, DAILY_CLOSING_HEADERS.length).setValues([DAILY_CLOSING_HEADERS]);
    }
  }
  return sheet;
}

function dateKey_(value, timezone) {
  const timestamp = timestampMs_(value);
  return timestamp == null ? '' : Utilities.formatDate(new Date(timestamp), timezone, 'yyyy-MM-dd');
}

// Google Sheets แปลงข้อความ "2026-12-27 17:00" เป็นชนิดวันที่เอง getValues จึงคืน Date
// คืนเป็น "yyyy-MM-dd HH:mm" (หรือ "yyyy-MM-dd" ถ้าไม่มีเวลา) เสมอ เพื่อให้เทียบวันนัดได้
function scheduledText_(value) {
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return '';
    const day = Utilities.formatDate(value, DAILY_SALES_TIMEZONE, 'yyyy-MM-dd');
    const time = Utilities.formatDate(value, DAILY_SALES_TIMEZONE, 'HH:mm');
    return time === '00:00' ? day : day + ' ' + time;
  }
  const text = String(value || '').trim();
  const dmy = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(.*)$/);
  return dmy ? dmy[3] + '-' + dmy[2].padStart(2, '0') + '-' + dmy[1].padStart(2, '0') + dmy[4] : text;
}

function todayDateKey_() {
  return Utilities.formatDate(new Date(), DAILY_SALES_TIMEZONE, 'yyyy-MM-dd');
}

function validDateKey_(value) {
  const date = String(value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + 'T00:00:00Z');
  return !isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function dailyClosingRecord_(date) {
  const sheet = getDailySalesClosingSheet_(false);
  if (!sheet || sheet.getLastRow() < 2) return null;
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '') === date) {
      return {
        closedAt: rows[i][1] instanceof Date ? rows[i][1].toISOString() : String(rows[i][1] || ''),
        completedOrderCount: Number(rows[i][2]) || 0,
        totalSales: Number(rows[i][3]) || 0,
        paymentTotals: JSON.parse(String(rows[i][4] || '{}')),
        pendingOrderCount: Number(rows[i][5]) || 0,
        cancelledOrderCount: Number(rows[i][6]) || 0,
        ordersWithoutAmount: Number(rows[i][7]) || 0,
        subtotalTotal: rows[i][8] === '' || rows[i][8] == null ? null : Number(rows[i][8]) || 0,
        serviceChargeTotal: Number(rows[i][9]) || 0,
        vatTotal: Number(rows[i][10]) || 0
      };
    }
  }
  return null;
}

function moneyNumber_(value) {
  if (typeof value === 'number') return isFinite(value) ? value : null;
  const normalized = String(value == null ? '' : value).replace(/,/g, '').replace(/[^\d.-]/g, '');
  if (!normalized) return null;
  const amount = Number(normalized);
  return isFinite(amount) ? amount : null;
}

function dailySalesSummary_(sheet, date, sourceFilter) {
  if (!validDateKey_(date)) throw new Error('Date must be YYYY-MM-DD');
  const timezone = DAILY_SALES_TIMEZONE;
  const grouped = Object.create(null);
  const filterNorm = sourceFilter ? normalizeSource_(sourceFilter) : '';
  const targets = filterNorm
    ? [{ sheet: getSourceSheet_(filterNorm, false, sheet), defaultSource: filterNorm }].filter(t => t.sheet)
    : getAllOrderSheets_(sheet);

  targets.forEach(entry => {
    const targetSheet = entry.sheet;
    if (!targetSheet || targetSheet.getLastRow() < 2) return;
    const map = headerMap_(targetSheet);
    if (map.menu == null || map.timestamp == null) return;
    const data = targetSheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!String(row[map.menu] || '').trim() || dateKey_(row[map.timestamp], timezone) !== date) continue;
      const orderId = map.orderId == null ? '' : String(row[map.orderId] || '');
      const rowSource = map.source != null && row[map.source] ? normalizeSource_(row[map.source]) : entry.defaultSource;
      const key = orderId ? (rowSource + '|' + orderId) : (targetSheet.getName() + '|legacy-row-' + (i + 1));
      let order = grouped[key];
      if (!order) {
        order = grouped[key] = { source: rowSource, statuses: [], price: null, payment: '', subtotal: null, serviceCharge: null, vat: null, scheduledFor: '' };
      }
      order.statuses.push(String(row[map.status] || '').trim().toLowerCase());
      if (!order.scheduledFor) order.scheduledFor = orderVisitDate_(row, map);
      if (order.price == null && map.price != null && row[map.price] !== '') {
        order.price = toSatang_(row[map.price]);
      }
      ['subtotal', 'serviceCharge', 'vat'].forEach(field => {
        if (order[field] == null && map[field] != null && row[map[field]] !== '') order[field] = toSatang_(row[map[field]]);
      });
      if (!order.payment && map.payment != null) order.payment = String(row[map.payment] || '').trim();
    }
  });

  const summary = {
    date: date,
    completedOrderCount: 0,
    pendingOrderCount: 0,
    scheduledOrderCount: 0,
    cancelledOrderCount: 0,
    ordersWithoutAmount: 0,
    totalSales: 0,
    subtotalTotal: 0,
    serviceChargeTotal: 0,
    vatTotal: 0,
    paymentTotals: {},
    sourceTotals: {},
    closed: false,
    closedAt: ''
  };
  Object.keys(grouped).forEach(key => {
    const order = grouped[key];
    const activeStatuses = order.statuses.filter(status => status !== 'cancelled');
    if (!activeStatuses.length) {
      summary.cancelledOrderCount++;
      return;
    }
    if (!activeStatuses.every(status => status === 'completed')) {
      const scheduledDate = String(order.scheduledFor || '').slice(0, 10);
      if (activeStatuses.every(status => status === 'scheduled') && validDateKey_(scheduledDate) && scheduledDate > date) {
        summary.scheduledOrderCount++;
        return;
      }
      summary.pendingOrderCount++;
      return;
    }

    summary.completedOrderCount++;
    if (order.price == null) {
      summary.ordersWithoutAmount++;
      return;
    }
    // ยอดขายรวมเป็นสตางค์ — ออร์เดอร์เก่าที่ไม่มีคอลัมน์ SC/VAT นับเป็นค่าอาหารทั้งหมด
    summary.totalSales += order.price;
    const hasBill = order.subtotal != null;
    summary.subtotalTotal += hasBill ? order.subtotal : order.price;
    summary.serviceChargeTotal += hasBill ? (order.serviceCharge || 0) : 0;
    summary.vatTotal += hasBill ? (order.vat || 0) : 0;
    const payment = order.payment || 'ไม่ระบุ';
    summary.paymentTotals[payment] = (summary.paymentTotals[payment] || 0) + order.price;
    summary.sourceTotals[order.source] = (summary.sourceTotals[order.source] || 0) + order.price;
  });
  ['totalSales', 'subtotalTotal', 'serviceChargeTotal', 'vatTotal'].forEach(field => {
    summary[field] = satangToBaht_(summary[field]);
  });
  Object.keys(summary.paymentTotals).forEach(payment => {
    summary.paymentTotals[payment] = satangToBaht_(summary.paymentTotals[payment]);
  });
  Object.keys(summary.sourceTotals).forEach(src => {
    summary.sourceTotals[src] = satangToBaht_(summary.sourceTotals[src]);
  });

  const record = dailyClosingRecord_(date);
  if (record) {
    summary.completedOrderCount = record.completedOrderCount;
    summary.totalSales = record.totalSales;
    summary.paymentTotals = record.paymentTotals;
    summary.pendingOrderCount = record.pendingOrderCount;
    summary.cancelledOrderCount = record.cancelledOrderCount;
    summary.ordersWithoutAmount = record.ordersWithoutAmount;
    if (record.subtotalTotal != null) {
      summary.subtotalTotal = record.subtotalTotal;
      summary.serviceChargeTotal = record.serviceChargeTotal;
      summary.vatTotal = record.vatTotal;
    }
    summary.closed = true;
    summary.closedAt = record.closedAt;
  }
  return summary;
}

function closeDailySales_(sheet, data) {
  const date = String(data.date || '');
  if (!validDateKey_(date)) throw new Error('Date must be YYYY-MM-DD');
  if (date !== todayDateKey_()) throw new Error('Only today sales can be closed');

  const existing = dailyClosingRecord_(date);
  if (existing) {
    const summary = dailySalesSummary_(sheet, date);
    summary.alreadyClosed = true;
    return json({ status: 'success', summary: summary });
  }

  const summary = dailySalesSummary_(sheet, date);
  if (summary.pendingOrderCount > 0) {
    throw new Error('Cannot close sales while ' + summary.pendingOrderCount + ' order(s) are still pending');
  }
  if (summary.ordersWithoutAmount > 0) {
    throw new Error('Cannot close sales: ' + summary.ordersWithoutAmount + ' completed order(s) have no valid price');
  }

  const closingSheet = getDailySalesClosingSheet_(true);
  closingSheet.appendRow([
    date, new Date(), summary.completedOrderCount, summary.totalSales,
    JSON.stringify(summary.paymentTotals), summary.pendingOrderCount,
    summary.cancelledOrderCount, summary.ordersWithoutAmount,
    summary.subtotalTotal, summary.serviceChargeTotal, summary.vatTotal
  ]);
  summary.closed = true;
  summary.closedAt = new Date().toISOString();
  summary.alreadyClosed = false;
  return json({ status: 'success', summary: summary });
}

function getMonthlySalesClosingSheet_(create) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(MONTHLY_CLOSING_SHEET_NAME);
  if (!sheet && create) sheet = ss.insertSheet(MONTHLY_CLOSING_SHEET_NAME);
  if (create && sheet) {
    const width = Math.max(sheet.getLastColumn(), 1);
    const current = sheet.getLastRow() === 0 ? [] : sheet.getRange(1, 1, 1, width).getDisplayValues()[0];
    if (MONTHLY_CLOSING_HEADERS.some((label, i) => current[i] !== label)) {
      sheet.getRange(1, 1, 1, MONTHLY_CLOSING_HEADERS.length).setValues([MONTHLY_CLOSING_HEADERS]);
    }
  }
  return sheet;
}

function formatMonthKey_(year, month) {
  const y = parseInt(year, 10), m = parseInt(month, 10);
  if (!Number.isInteger(y) || y < 2020 || y > 2100 || !Number.isInteger(m) || m < 1 || m > 12) {
    throw new Error('Year and month are required');
  }
  return y + '-' + String(m).padStart(2, '0');
}

function monthlyClosingRecord_(monthKey) {
  const sheet = getMonthlySalesClosingSheet_(false);
  if (!sheet || sheet.getLastRow() < 2) return null;
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '') === monthKey) {
      return {
        closedAt: rows[i][1] instanceof Date ? rows[i][1].toISOString() : String(rows[i][1] || ''),
        completedOrderCount: Number(rows[i][2]) || 0,
        totalSales: Number(rows[i][3]) || 0,
        paymentTotals: JSON.parse(String(rows[i][4] || '{}')),
        pendingOrderCount: Number(rows[i][5]) || 0,
        cancelledOrderCount: Number(rows[i][6]) || 0,
        ordersWithoutAmount: Number(rows[i][7]) || 0,
        subtotalTotal: rows[i][8] === '' || rows[i][8] == null ? null : Number(rows[i][8]) || 0,
        serviceChargeTotal: Number(rows[i][9]) || 0,
        vatTotal: Number(rows[i][10]) || 0,
        dailyBreakdown: JSON.parse(String(rows[i][11] || '[]'))
      };
    }
  }
  return null;
}

function monthlySalesSummary_(sheet, year, month, sourceFilter) {
  const monthKey = formatMonthKey_(year, month);
  const y = parseInt(year, 10), m = parseInt(month, 10);
  const grouped = Object.create(null);
  const filterNorm = sourceFilter ? normalizeSource_(sourceFilter) : '';
  const targets = filterNorm
    ? [{ sheet: getSourceSheet_(filterNorm, false, sheet), defaultSource: filterNorm }].filter(t => t.sheet)
    : getAllOrderSheets_(sheet);

  targets.forEach(entry => {
    const targetSheet = entry.sheet;
    if (!targetSheet || targetSheet.getLastRow() < 2) return;
    const map = headerMap_(targetSheet);
    if (map.menu == null || map.timestamp == null) return;
    const data = targetSheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      const rowDate = dateKey_(row[map.timestamp], DAILY_SALES_TIMEZONE);
      if (!String(row[map.menu] || '').trim() || rowDate.slice(0, 7) !== monthKey) continue;
      const orderId = map.orderId == null ? '' : String(row[map.orderId] || '');
      const rowSource = map.source != null && row[map.source] ? normalizeSource_(row[map.source]) : entry.defaultSource;
      const key = orderId ? (rowSource + '|' + orderId) : (targetSheet.getName() + '|legacy-row-' + (i + 1));
      let order = grouped[key];
      if (!order) {
        order = grouped[key] = { source: rowSource, day: rowDate.slice(8, 10), statuses: [], price: null, payment: '', subtotal: null, serviceCharge: null, vat: null, scheduledFor: '' };
      }
      order.statuses.push(String(row[map.status] || '').trim().toLowerCase());
      if (!order.scheduledFor) order.scheduledFor = orderVisitDate_(row, map);
      if (order.price == null && map.price != null && row[map.price] !== '') order.price = toSatang_(row[map.price]);
      ['subtotal', 'serviceCharge', 'vat'].forEach(field => {
        if (order[field] == null && map[field] != null && row[map[field]] !== '') order[field] = toSatang_(row[map[field]]);
      });
      if (!order.payment && map.payment != null) order.payment = String(row[map.payment] || '').trim();
    }
  });

  const daily = Object.create(null);
  const summary = {
    year: y, month: m, monthKey: monthKey,
    completedOrderCount: 0, pendingOrderCount: 0, cancelledOrderCount: 0, ordersWithoutAmount: 0,
    totalSales: 0, subtotalTotal: 0, serviceChargeTotal: 0, vatTotal: 0,
    paymentTotals: {}, dailyBreakdown: [], closed: false, closedAt: ''
  };
  Object.keys(grouped).forEach(key => {
    const order = grouped[key];
    const activeStatuses = order.statuses.filter(status => status !== 'cancelled');
    if (!activeStatuses.length) { summary.cancelledOrderCount++; return; }
    if (!activeStatuses.every(status => status === 'completed')) {
      const scheduledMonth = String(order.scheduledFor || '').slice(0, 7);
      if (activeStatuses.every(status => status === 'scheduled') && scheduledMonth > monthKey) return;
      summary.pendingOrderCount++;
      return;
    }
    summary.completedOrderCount++;
    if (order.price == null) { summary.ordersWithoutAmount++; return; }
    summary.totalSales += order.price;
    const hasBill = order.subtotal != null;
    summary.subtotalTotal += hasBill ? order.subtotal : order.price;
    summary.serviceChargeTotal += hasBill ? (order.serviceCharge || 0) : 0;
    summary.vatTotal += hasBill ? (order.vat || 0) : 0;
    const payment = order.payment || 'ไม่ระบุ';
    summary.paymentTotals[payment] = (summary.paymentTotals[payment] || 0) + order.price;
    if (!daily[order.day]) daily[order.day] = { total: 0, completed: 0 };
    daily[order.day].total += order.price;
    daily[order.day].completed += 1;
  });
  ['totalSales', 'subtotalTotal', 'serviceChargeTotal', 'vatTotal'].forEach(field => {
    summary[field] = satangToBaht_(summary[field]);
  });
  Object.keys(summary.paymentTotals).forEach(payment => {
    summary.paymentTotals[payment] = satangToBaht_(summary.paymentTotals[payment]);
  });
  summary.dailyBreakdown = Object.keys(daily).sort().map(day => ({
    day: monthKey + '-' + day,
    total: satangToBaht_(daily[day].total),
    completed: daily[day].completed
  }));

  const record = monthlyClosingRecord_(monthKey);
  if (record) {
    summary.completedOrderCount = record.completedOrderCount;
    summary.totalSales = record.totalSales;
    summary.paymentTotals = record.paymentTotals;
    summary.pendingOrderCount = record.pendingOrderCount;
    summary.cancelledOrderCount = record.cancelledOrderCount;
    summary.ordersWithoutAmount = record.ordersWithoutAmount;
    if (record.subtotalTotal != null) {
      summary.subtotalTotal = record.subtotalTotal;
      summary.serviceChargeTotal = record.serviceChargeTotal;
      summary.vatTotal = record.vatTotal;
    }
    summary.dailyBreakdown = record.dailyBreakdown;
    summary.closed = true;
    summary.closedAt = record.closedAt;
  }
  return summary;
}

function closeMonthlySales_(sheet, data) {
  const monthKey = formatMonthKey_(data.year, data.month);
  const existing = monthlyClosingRecord_(monthKey);
  if (existing) {
    const summary = monthlySalesSummary_(sheet, data.year, data.month);
    summary.alreadyClosed = true;
    return json({ status: 'success', summary: summary });
  }
  const summary = monthlySalesSummary_(sheet, data.year, data.month);
  if (summary.pendingOrderCount > 0) {
    throw new Error('Cannot close sales while ' + summary.pendingOrderCount + ' order(s) are still pending');
  }
  if (summary.ordersWithoutAmount > 0) {
    throw new Error('Cannot close sales: ' + summary.ordersWithoutAmount + ' completed order(s) have no valid price');
  }
  const closingSheet = getMonthlySalesClosingSheet_(true);
  closingSheet.appendRow([
    monthKey, new Date(), summary.completedOrderCount, summary.totalSales,
    JSON.stringify(summary.paymentTotals), summary.pendingOrderCount,
    summary.cancelledOrderCount, summary.ordersWithoutAmount,
    summary.subtotalTotal, summary.serviceChargeTotal, summary.vatTotal,
    JSON.stringify(summary.dailyBreakdown)
  ]);
  summary.closed = true;
  summary.closedAt = new Date().toISOString();
  summary.alreadyClosed = false;
  return json({ status: 'success', summary: summary });
}

function headerKey_(value) {
  const compact = String(value || '').trim().toLowerCase().replace(/[\s_-]/g, '');
  const aliases = {
    timestamp: 'timestamp', time: 'time', 'เวลา': 'time',
    room: 'room', name: 'name', guest: 'name', 'ชื่อ': 'name',
    phone: 'phone', telephone: 'phone',
    menu: 'menu', menudetails: 'menu',
    quantity: 'quantity', qty: 'quantity', 'จำนวน': 'quantity',
    price: 'price', totalprice: 'price',
    status: 'status',
    payment: 'payment', paymentmethod: 'payment', 'ช่องทางชำระเงิน': 'payment',
    orderid: 'orderId', cancelreason: 'cancelReason',
    slip: 'slip', slipurl: 'slip', 'สลิป': 'slip',
    printed: 'printed', printstatus: 'printed',
    station: 'station', 'สเตชัน': 'station', 'สถานี': 'station',
    subtotal: 'subtotal', 'ค่าอาหาร': 'subtotal',
    servicecharge: 'serviceCharge', 'ค่าบริการ': 'serviceCharge', 'เซอร์วิสชาร์จ': 'serviceCharge',
    vat: 'vat', 'ภาษีมูลค่าเพิ่ม': 'vat',
    source: 'source', 'ที่มา': 'source',
    queueno: 'queueNo', queue: 'queueNo', 'เลขคิว': 'queueNo', 'คิว': 'queueNo',
    scheduledfor: 'scheduledFor', scheduled: 'scheduledFor', 'เวลานัด': 'scheduledFor',
    bookingmeta: 'bookingMeta', 'ข้อมูลจอง': 'bookingMeta',
    acceptedat: 'acceptedAt', 'เวลารับออเดอร์': 'acceptedAt'
  };
  return aliases[compact] || compact;
}

function headerMap_(sheet) {
  const width = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, width).getDisplayValues()[0];
  return mapHeaders_(headers);
}

function mapHeaders_(headers) {
  const map = Object.create(null);
  headers.forEach((value, i) => {
    const key = headerKey_(value);
    if (key && map[key] == null) map[key] = i;
  });
  return map;
}

// อ่านค่าทั้งคอลัมน์ (ไม่รวมหัวตาราง) ครั้งเดียว แทนการอ่านทั้งชีต
function columnValues_(sheet, columnIndex) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, columnIndex + 1, lastRow - 1, 1).getValues().map(row => row[0]);
}

function orderRowIndexes_(rows, map, orderId) {
  const rowIndexes = [];
  if (map.orderId == null || !orderId) return rowIndexes;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][map.orderId] || '') === orderId) rowIndexes.push(i + 1);
  }
  return rowIndexes;
}

// เขียนค่าลงคอลัมน์เดียวเป็นช่วงแถวติดกัน ลดจำนวนครั้งที่เรียก Sheets API
// updates = [[rowIndex, value], ...]
function writeColumn_(sheet, columnIndex, updates) {
  if (columnIndex == null || !updates.length) return;
  const sorted = updates.slice().sort((a, b) => a[0] - b[0]);
  let start = 0;
  for (let i = 1; i <= sorted.length; i++) {
    if (i === sorted.length || sorted[i][0] !== sorted[i - 1][0] + 1) {
      const run = sorted.slice(start, i);
      sheet.getRange(run[0][0], columnIndex + 1, run.length, 1).setValues(run.map(entry => [entry[1]]));
      start = i;
    }
  }
}

function ensureOrderColumns_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    return;
  }

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const anchors = { time: 'timestamp', name: 'room', phone: 'name', quantity: 'menu' };
  for (const label of HEADERS) {
    const key = headerKey_(label);
    const index = headers.findIndex(value => headerKey_(value) === key);
    if (index >= 0) {
      if (headers[index] !== label) sheet.getRange(1, index + 1).setValue(label);
      continue;
    }
    const anchor = headers.findIndex(value => headerKey_(value) === anchors[key]);
    const after = anchor < 0 ? headers.length : anchor + 1;
    sheet.insertColumnAfter(after);
    sheet.getRange(1, after + 1).setValue(label);
    headers.splice(after, 0, label);
  }
}

function formatTime_(value, timezone) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, timezone, 'HH:mm');
  }
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? '' : Utilities.formatDate(parsed, timezone, 'HH:mm');
}

function timestampMs_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return value.getTime();
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed.getTime();
}

function isOverduePending_(status, timestamp, nowMs) {
  const created = timestampMs_(timestamp);
  return String(status || '').trim().toLowerCase() === 'pending'
    && created != null && nowMs - created >= PAYMENT_TIMEOUT_MS;
}

function normalizeStation_(value) {
  const station = String(value || '').trim().toUpperCase();
  return VALID_STATIONS.indexOf(station) >= 0 ? station : '';
}

// registry: ส่งเข้ามาเมื่อเรียกในลูป เพราะ getOrderSourceRegistry_ อ่าน Script Properties ซึ่งมีโควตาต่อวัน
function normalizeSource_(value, registry) {
  const source = String(value || '').trim().toUpperCase();
  const reg = registry || getOrderSourceRegistry_();
  return reg[source] ? source : 'HOTEL';
}

function queuePrefixForSource_(source) {
  const norm = normalizeSource_(source);
  const reg = getOrderSourceRegistry_();
  return (reg[norm] && reg[norm].queuePrefix) || QUEUE_PREFIX_BY_SOURCE[norm] || 'H';
}

function safeDriveSlipUrl_(value) {
  const url = String(value || '').trim();
  if (!url) return '';
  if (/^https:\/\/(drive|docs)\.google\.com\//i.test(url)) return url;
  return '';
}

function parseBookingMeta_(value) {
  if (!value) return null;
  if (typeof value === 'object') return value;
  const text = String(value).trim();
  if (!text) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (error) {
    return null;
  }
}

// รันเลขคิวรายวันแยกตามหมวดอักษร (H-001 = โรงแรม, R-001 = จองคิว/จองโต๊ะ, C-001 = Cookie, และช่องทางอื่นๆ) ภายใต้ LockService
function nextQueueNo_(rows, map, source, dateKey) {
  const prefix = queuePrefixForSource_(source) + '-';
  let max = 0;
  if (map.queueNo != null) {
    for (let i = 1; i < rows.length; i++) {
      const q = String(rows[i][map.queueNo] || '').trim().toUpperCase();
      if (q.indexOf(prefix) !== 0) continue;
      const acceptedDate = map.acceptedAt != null ? dateKey_(rows[i][map.acceptedAt], DAILY_SALES_TIMEZONE) : '';
      const rowDate = acceptedDate || dateKey_(rows[i][map.timestamp], DAILY_SALES_TIMEZONE);
      if (rowDate !== dateKey) continue;
      const num = parseInt(q.slice(prefix.length), 10);
      if (isFinite(num) && num > max) max = num;
    }
  }
  return prefix + String(max + 1).padStart(3, '0');
}

function notifyBookingSystem_(bookingCode, decision, extra) {
  let updated = updateReservationSheetRow_(bookingCode, decision, extra);
  if (typeof UrlFetchApp === 'undefined' || !bookingCode) return updated;
  try {
    const props = PropertiesService.getScriptProperties();
    const url = props.getProperty(BOOKING_API_URL_PROPERTY);
    const token = props.getProperty(BOOKING_SYNC_TOKEN_PROPERTY) || props.getProperty(KDS_ACTION_TOKEN_PROPERTY);
    if (!url || !token) return updated;
    const body = Object.assign({
      api: 'kdsDecision',
      syncToken: token,
      code: String(bookingCode),
      decision: String(decision)
    }, extra || {});
    UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'text/plain;charset=utf-8',
      payload: JSON.stringify(body),
      muteHttpExceptions: true
    });
    return true;
  } catch (error) {
    console.error('notifyBookingSystem_ failed for ' + bookingCode + ': ' + error.message);
    return updated;
  }
}

// ===== ซิงก์คิวจองโต๊ะจาก Google Sheet รัชโยธิน (1T-gB3TEeho61NTtK35bBNTmsML5DL8dm7s956yqu1n8) =====
function isGridSheet_(sheet) {
  if (!sheet) return false;
  if (typeof sheet.getType === 'function') {
    try {
      const sheetType = String(sheet.getType() || '').toUpperCase();
      if (sheetType && sheetType !== 'GRID') return false;
    } catch (error) {
      return false;
    }
  }
  return true;
}

function getReservationSheet_() {
  if (typeof SpreadsheetApp === 'undefined' || typeof SpreadsheetApp.openById !== 'function') return null;
  const props = PropertiesService.getScriptProperties();
  const sheetId = String(props.getProperty(RESERVATION_SHEET_ID_PROPERTY) || RESERVATION_SHEET_ID_DEFAULT).trim();
  const rawGid = props.getProperty(RESERVATION_SHEET_GID_PROPERTY);
  const gid = rawGid != null && rawGid !== '' ? Number(rawGid) : RESERVATION_SHEET_GID_DEFAULT;
  if (!sheetId) return null;
  const ss = SpreadsheetApp.openById(sheetId);
  // ข้ามชีตประเภท OBJECT (แท็บกราฟ/ชาร์ต) หรือ DATASOURCE เพื่อไม่ให้เกิด Exception: ชีต OBJECT ไม่รองรับการดำเนินการนี้
  const gridSheets = ss.getSheets().filter(isGridSheet_);
  if (!gridSheets.length) return null;
  const byGid = gridSheets.find(s => s.getSheetId() === gid);
  if (byGid) return byGid;
  const byMaster = gridSheets.find(s => /^master\s*database$/i.test(String(s.getName() || '').trim()));
  if (byMaster) return byMaster;
  const byBookingName = gridSheets.find(s => /(booking|reserv|queue|จอง|คิว|database|response|การตอบ)/i.test(String(s.getName() || '')));
  if (byBookingName) return byBookingName;
  return gridSheets.find(s => { try { return s.getLastRow() >= 2; } catch (e) { return false; } })
    || gridSheets[0];
}

function reservationHeaderMap_(headers) {
  const map = {};
  const usedCols = Object.create(null);
  const matchers = [
    ['timestamp', /(timestamp|ประทับเวลา|เวลาที่บันทึก|วันที่บันทึก|^เวลาที่จอง$)/i],
    ['code', /(bookingcode|รหัสการจอง|รหัสจอง|เลขที่จอง|orderid|^code$|^รหัส$)/i],
    ['queueNo', /(queueno|เลขคิว|หมายเลขคิว|^คิว$)/i],
    ['branch', /(สาขา|branch)/i],
    ['channel', /(channel|ช่องทางการจอง|ช่องทาง|source)/i],
    ['date', /(bookingdate|วันที่จอง|วันที่ใช้บริการ|วันที่มารับประทาน|วันจอง|วันเดือนปี|^date$|^วันที่$)/i],
    ['slot', /(timeslot|รอบเวลา|ช่วงเวลา|เวลาจอง|เวลาที่มารับประทาน|^slot$|^รอบ$|^เวลา$)/i],
    ['zone', /(โซนที่นั่ง|โซน|zone|area)/i],
    ['name', /(ชื่อลูกค้า|ชื่อผู้จอง|ชื่อนามสกุล|customer|guest|^name$|^ชื่อ$)/i],
    ['phone', /(เบอร์โทรศัพท์|เบอร์โทร|เบอร์มือถือ|เบอร์ติดต่อ|หมายเลขโทรศัพท์|telephone|mobile|phone|^tel$|^เบอร์$|^โทร$)/i],
    ['line', /(lineid|^line$|ไลน์)/i],
    ['guests', /(จำนวนท่าน|จำนวนคน|จำนวนผู้ใช้บริการ|จำนวนแขก|guests|pax|party|^จำนวน$)/i],
    ['tables', /(จำนวนโต๊ะ|โต๊ะที่ใช้|tables|^โต๊ะ$)/i],
    ['special', /(ความต้องการพิเศษ|หมายเหตุพิเศษ|special|request)/i],
    ['preorderFlag', /(^สั่งล่วงหน้า$|การสั่งล่วงหน้า|สั่งอาหารล่วงหน้าหรือไม่|preorderflag)/i],
    ['depositStatus', /(สถานะการมัดจำ|สถานะมัดจำ|depositstatus)/i],
    ['depositAmount', /(จำนวนเงินมัดจำ|ยอดมัดจำ|ยอดโอน|depositamount|deposit|^มัดจำ$|^amount$)/i],
    ['reference', /(เลขอ้างอิง|อ้างอิงการโอน|reference|^อ้างอิง$|^ref$)/i],
    ['status', /(สถานะการจอง|^status$|^สถานะ$)/i],
    ['tableNo', /(หมายเลขโต๊ะ|โต๊ะที่จัด|เลขโต๊ะ|assignedtable)/i],
    ['kdsNote', /(kdsnote|หมายเหตุร้าน|บันทึกของพนักงาน|คิวร้าน|^kds$)/i],
    ['note', /(รายละเอียดเพิ่มเติม|^หมายเหตุ$|^note$|^notes$)/i],
    ['recorder', /(ผู้บันทึก|ผู้ลงข้อมูล|recorder)/i],
    ['foodTotal', /(ยอดอาหารรวม|ยอดอาหารล่วงหน้า|ยอดอาหาร|ราคาอาหาร|foodtotal|^ยอดรวม$|^price$|^total$)/i],
    ['menu', /(รายการอาหารที่สั่ง|รายการอาหารล่วงหน้า|อาหารที่สั่งล่วงหน้า|สั่งอาหารล่วงหน้า|รายละเอียดอาหาร|รายการสั่งอาหาร|รายการอาหาร|อาหารล่วงหน้า|preorder|^เมนู$|^menu$|^items$)/i],
    ['slip', /(สลิปโอนเงิน|หลักฐานการโอน|slipurl|^สลิป$|^slip$)/i]
  ];
  (headers || []).forEach((raw, idx) => {
    const compact = String(raw || '').trim().toLowerCase().replace(/[\s_\-/.()]/g, '');
    if (!compact) return;
    for (let m = 0; m < matchers.length; m++) {
      const key = matchers[m][0], rx = matchers[m][1];
      if (map[key] == null && rx.test(compact)) {
        map[key] = idx;
        usedCols[idx] = true;
        break;
      }
    }
  });
  // Positional fallback เฉพาะชีตที่ไม่มีหัวตาราง (ป้องกันทับคอลัมน์จริงใน Master Database 25 คอลัมน์)
  if (Object.keys(map).length < 5) {
    const defaults = {
      timestamp: 0, channel: 1, code: 2, name: 3, phone: 4, line: 5,
      date: 6, slot: 7, guests: 8, tables: 9, zone: 10, special: 11,
      depositStatus: 12, depositAmount: 13, reference: 14, status: 15,
      kdsNote: 16, note: 17, recorder: 18, foodTotal: 19, menu: 20
    };
    const width = (headers || []).length;
    Object.keys(defaults).forEach(key => {
      const col = defaults[key];
      if (map[key] == null && col < width && !usedCols[col]) {
        map[key] = col;
        usedCols[col] = true;
      }
    });
  }
  return map;
}

// Google Sheets เก็บวันที่/เวลาเป็นเลข (46387 = 31/12/2026, 0.7916666667 = 19:00)
// ช่องที่ไม่ได้ตั้งรูปแบบวันที่/เวลาไว้จะส่งเลขดิบออกมา จึงต้องแปลงกลับก่อนใช้
function sheetSerialDateIso_(value) {
  const text = String(value == null ? '' : value).trim();
  if (!/^\d{5}(\.\d+)?$/.test(text)) return '';
  const day = Math.floor(Number(text));
  if (day < 40000 || day > 60000) return '';
  return new Date(Date.UTC(1899, 11, 30) + day * 86400000).toISOString().slice(0, 10);
}

// คืนรอบเวลาเป็น "HH:mm" เมื่อค่าที่ได้เป็นเลขดิบ เวลามีวินาที หรือ AM/PM ช่วงเวลาอย่าง "19:00 - 21:00" คงเดิม
function normalizeBookingSlot_(value) {
  if (value instanceof Date) return isNaN(value.getTime()) ? '' : Utilities.formatDate(value, DAILY_SALES_TIMEZONE, 'HH:mm');
  const text = String(value == null ? '' : value).trim();
  if (/^\d*\.\d+$/.test(text)) {
    const minutes = Math.round((Number(text) % 1) * 1440) % 1440;
    return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
  }
  const clock = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
  if (!clock) return text;
  let hour = Number(clock[1]);
  if (clock[3]) hour = hour % 12 + (/pm/i.test(clock[3]) ? 12 : 0);
  return String(hour).padStart(2, '0') + ':' + clock[2];
}

// คิวที่นำเข้าก่อนมีตัวแปลงนี้ยังเก็บเลขดิบไว้ใน bookingMeta จึงแปลงทุกครั้งที่อ่าน (ไม่เขียนทับชีต)
function normalizeReservationMeta_(meta) {
  if (!meta || typeof meta !== 'object') return meta;
  const serialIso = sheetSerialDateIso_(meta.dmy) || sheetSerialDateIso_(meta.iso);
  const fixed = Object.assign({}, meta, { slot: normalizeBookingSlot_(meta.slot) });
  if (serialIso) {
    const parsed = parseReservationDate_(serialIso);
    fixed.iso = parsed.iso;
    fixed.dmy = parsed.dmy;
  }
  return fixed;
}

// วันนัดจริงของคิว (yyyy-MM-dd): ใช้ bookingMeta ก่อน เพราะช่อง Scheduled For ของคิวเก่า
// อาจเป็นวันที่รับคิวแทนวันนัด (ตอนนำเข้าอ่านเลขวันที่ดิบไม่ออก) จนปิดรอบไม่ได้
function orderVisitDate_(row, map) {
  const meta = normalizeReservationMeta_(map.bookingMeta == null ? null : parseBookingMeta_(row[map.bookingMeta])) || {};
  const scheduled = map.scheduledFor == null ? '' : scheduledText_(row[map.scheduledFor]);
  return String(meta.iso || scheduled || '').slice(0, 10);
}

function reservationScheduledFor_(iso, slot) {
  const start = String(slot || '').match(/^(\d{1,2}:\d{2})/);
  return iso ? iso + (start ? ' ' + start[1] : '') : String(slot || '');
}

function parseReservationDate_(value) {
  if (value == null || value === '') return { iso: '', dmy: '' };
  const serialIso = sheetSerialDateIso_(value);
  if (serialIso) return parseReservationDate_(serialIso);
  if (value instanceof Date && !isNaN(value.getTime())) {
    const iso = Utilities.formatDate(value, DAILY_SALES_TIMEZONE, 'yyyy-MM-dd');
    const p = iso.split('-');
    return { iso: iso, dmy: Number(p[2]) + '/' + Number(p[1]) + '/' + p[0] };
  }
  const s = String(value).trim();
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    let y = Number(m[1]); if (y > 2400) y -= 543;
    const mo = Number(m[2]), d = Number(m[3]);
    const iso = y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    return validDateKey_(iso) ? { iso: iso, dmy: d + '/' + mo + '/' + y } : { iso: '', dmy: s };
  }
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) {
    let y = Number(m[3]); if (y > 2400) y -= 543;
    const d = Number(m[1]), mo = Number(m[2]);
    const iso = y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    return validDateKey_(iso) ? { iso: iso, dmy: d + '/' + mo + '/' + y } : { iso: '', dmy: s };
  }
  return { iso: '', dmy: s };
}

function guessReservationItemStation_(name) {
  const text = String(name || '');
  if (/pizza|พิซซ่า|披萨/i.test(text)) return 'PIZZA';
  if (/(เค้ก|บราวนี่|ทีรามิสุ|เบเกอรี่|กาแฟ|ชาไทย|ชามะนาว|ชาเขียว|มัทฉะ|โซดา|สมูทตี้|ปั่น|น้ำแร่|น้ำเปล่า|เบียร์|ไวน์|\b(cake|brownie|tiramisu|bakery|wine|beer|coffee|tea|latte|matcha|soda|smoothie|juice|kombucha|coke|sprite|water)\b)/i.test(text)) return 'BAR';
  return 'KITCHEN';
}

function parseReservationMenuItems_(rawMenu) {
  const text = String(rawMenu || '').trim();
  if (!text || /ไม่สั่งอาหาร|no pre-?order/i.test(text)) return [];
  const cleaned = text.replace(/^ยอดอาหาร[^:]*:\s*/i, '');
  const parts = cleaned.split(/\r?\n|\s*;\s*/).map(s => s.trim()).filter(Boolean);
  const items = [];
  parts.forEach(part => {
    const m = part.match(/^(.*?)\s*(?:\(x(\d+)\)|[x×]\s*(\d+))(?:\s*\[([^\]]*)\])?$/i);
    if (m) {
      const name = m[1].trim();
      const qty = Math.max(1, parseInt(m[2] || m[3], 10) || 1);
      const note = m[4] ? m[4].trim() : '';
      if (name) items.push({ name: name, quantity: qty, price: 0, note: note, station: guessReservationItemStation_(name) });
    } else if (part.length > 1) {
      items.push({ name: part, quantity: 1, price: 0, note: '', station: guessReservationItemStation_(part) });
    }
  });
  return items;
}

function extractDriveSlipUrl_(values) {
  for (let i = 0; i < values.length; i++) {
    const text = String(values[i] || '');
    const m = text.match(/https:\/\/(?:drive|docs)\.google\.com\/[^\s|]+/i);
    if (m) return m[0];
  }
  return '';
}

function formatReservationGuestName_(name, phone) {
  const n = String(name || '').trim();
  const p = String(phone || '').trim();
  if (!p) return n;
  if (!n) return 'โทร ' + p;
  const digits = p.replace(/\D/g, '');
  if (digits && n.replace(/\D/g, '').indexOf(digits) >= 0) return n;
  return n + ' · โทร ' + p;
}

function formatReservationSummaryItem_(meta, foodCount) {
  const m = meta || {};
  const datePart = String(m.dmy || m.iso || '').trim();
  const slotPart = String(m.slot || '').trim();
  const when = [datePart ? ('วันที่ ' + datePart) : '', slotPart ? ('เวลา ' + slotPart) : ''].filter(Boolean).join(' ') || 'ไม่ระบุวันเวลา';
  const guests = Number(m.guests) || 1;
  const zone = String(m.zone || '').trim();
  const party = guests + ' ท่าน' + (zone ? ' · ' + zone : '');
  const hasPreorder = !!(m.preorder || foodCount > 0);
  let preLabel;
  if (hasPreorder) {
    const bits = ['สั่งอาหารล่วงหน้า' + (foodCount > 0 ? ' ' + foodCount + ' รายการ' : '')];
    if (Number(m.foodTotal) > 0) bits.push('ยอด ฿' + Number(m.foodTotal));
    if (Number(m.depositAmount) > 0) bits.push('มัดจำ ฿' + Number(m.depositAmount));
    if (m.reference) bits.push('อ้างอิง ' + m.reference);
    preLabel = bits.join(' · ');
  } else {
    preLabel = 'การสั่งล่วงหน้า: ไม่ได้สั่งอาหารล่วงหน้า (จองโต๊ะอย่างเดียว' + (Number(m.minSpend) > 0 ? ' · ขั้นต่ำ ฿' + Number(m.minSpend) : '') + ')';
  }
  if (m.special) preLabel += ' · พิเศษ: ' + m.special;
  return '📅 ' + when + ' (' + party + ') [' + preLabel + ']';
}

function syncReservationSheet_(sheet, options) {
  const opts = options || {};
  const refreshPending = opts.refreshPending === true;
  const rsvSheet = getReservationSheet_();
  if (!rsvSheet) {
    return { status: 'success', sheetName: '', sheetGid: null, targetSheetName: 'Reservation Queue', imported: 0, updated: 0, skipped: 0, totalRows: 0, importedCodes: [], updatedCodes: [] };
  }
  const sheetName = typeof rsvSheet.getName === 'function' ? rsvSheet.getName() : '';
  const sheetGid = typeof rsvSheet.getSheetId === 'function' ? rsvSheet.getSheetId() : null;
  if (rsvSheet.getLastRow() < 2) {
    return { status: 'success', sheetName: sheetName, sheetGid: sheetGid, targetSheetName: 'Reservation Queue', imported: 0, updated: 0, skipped: 0, totalRows: 0, importedCodes: [], updatedCodes: [] };
  }
  // ย้ายคิวจองที่อาจเคยอยู่ในชีต Orders ไปยังชีต Reservation Queue ก่อนซิงก์
  const migrated = migrateMisplacedChannelRows_(sheet);
  const targetSheet = getSourceSheet_('RESERVATION', true, sheet) || sheet;
  ensureOrderColumns_(targetSheet);
  const orderRange = targetSheet.getDataRange();
  const orderRows = orderRange.getValues();
  const orderMap = mapHeaders_(orderRange.getDisplayValues()[0] || []);
  const existingRowIndexes = Object.create(null);
  if (orderMap.orderId != null) {
    for (let i = 1; i < orderRows.length; i++) {
      const id = String(orderRows[i][orderMap.orderId] || '').trim();
      if (id) {
        if (!existingRowIndexes[id]) existingRowIndexes[id] = [];
        existingRowIndexes[id].push(i + 1);
      }
    }
  }

  const rsvRange = rsvSheet.getDataRange();
  const rsvValues = rsvRange.getValues();
  const rsvDisplay = rsvRange.getDisplayValues();
  const rawHeaders = rsvDisplay[0] || [];
  const rMap = reservationHeaderMap_(rawHeaders);
  const today = todayDateKey_();
  const cellVal = (row, disp, key) => {
    const idx = rMap[key];
    return idx == null ? '' : (disp[idx] != null && disp[idx] !== '' ? String(disp[idx]).trim() : String(row[idx] == null ? '' : row[idx]).trim());
  };

  let imported = 0, updated = 0, skipped = 0;
  const importedCodes = [], updatedCodes = [];
  for (let i = 1; i < rsvValues.length; i++) {
    const row = rsvValues[i], disp = rsvDisplay[i];
    const codeRaw = cellVal(row, disp, 'code');
    const name = cellVal(row, disp, 'name');
    const phone = cellVal(row, disp, 'phone');
    if (!codeRaw && !name && !phone) continue;
    // ข้ามแถวผิดรูปแบบที่เขียนคำว่า "เว็บ Web" ลงช่องรหัสจองโดยไม่มีชื่อและเบอร์โทร (จาก WebApp.gs เวอร์ชัน 21 คอลัมน์เก่า)
    if (/^(เว็บ\s*web|web|เว็บ)$/i.test(codeRaw) && !name && !phone) {
      skipped++; continue;
    }

    // แยกสาขาชัดเจน: ข้ามแถวที่ระบุว่าเป็น Mana Garden
    const branchText = cellVal(row, disp, 'branch');
    if (branchText && /garden|การ์เด้น/i.test(branchText) && !/ratch|รัชโยธิน/i.test(branchText)) {
      skipped++; continue;
    }

    const statusText = cellVal(row, disp, 'status');
    if (/ยกเลิก|cancel|เสร็จสิ้น|completed|no[\s-]*show|ไม่มา/i.test(statusText)) {
      skipped++; continue;
    }

    const dateIdx = rMap.date;
    const rawDate = dateIdx != null ? row[dateIdx] : '';
    const parsedDate = parseReservationDate_(rawDate || cellVal(row, disp, 'date'));
    const isPendingInSheet = !statusText || /รอยืนยัน|pending|รอ/i.test(statusText);
    if (parsedDate.iso && parsedDate.iso < today && !isPendingInSheet) {
      skipped++; continue;
    }

    const bookingCode = codeRaw || ('RSV-' + (parsedDate.iso || today).replace(/-/g, '') + '-R' + (i + 1));
    const slot = normalizeBookingSlot_(cellVal(row, disp, 'slot'));
    const guestsNum = Math.max(1, parseInt(String(cellVal(row, disp, 'guests')).replace(/[^\d]/g, ''), 10) || 2);
    const tablesRaw = parseInt(String(cellVal(row, disp, 'tables')).replace(/[^\d]/g, ''), 10);
    const tablesNum = tablesRaw > 0 ? tablesRaw : Math.max(1, Math.ceil(guestsNum / 4));
    const zone = cellVal(row, disp, 'zone') || 'ห้องแอร์';
    const special = cellVal(row, disp, 'special');
    const depositStatus = cellVal(row, disp, 'depositStatus');
    const depositAmount = moneyNumber_(cellVal(row, disp, 'depositAmount')) || 0;
    const reference = cellVal(row, disp, 'reference');
    const noteText = cellVal(row, disp, 'note');
    const kdsNoteText = cellVal(row, disp, 'kdsNote');
    const tableNoText = cellVal(row, disp, 'tableNo');
    const sheetQueueText = cellVal(row, disp, 'queueNo');
    const preorderFlagText = cellVal(row, disp, 'preorderFlag');
    const foodTotal = moneyNumber_(cellVal(row, disp, 'foodTotal')) || 0;
    const menuRaw = cellVal(row, disp, 'menu');
    let items = parseReservationMenuItems_(menuRaw);
    if (!items.length && /ยอดอาหาร[^:]*:/i.test(noteText)) {
      const noteMenuPart = noteText.split('|')[0];
      items = parseReservationMenuItems_(noteMenuPart);
    }
    const preorderFlagYes = Boolean(preorderFlagText)
      && /^(ใช่|yes|true|สั่ง|สั่งล่วงหน้า|สั่งอาหาร|มี)/i.test(preorderFlagText)
      && !/^(ไม่|no|false|ไม่มี|ไม่ได้)/i.test(preorderFlagText);
    const preorder = items.length > 0 || foodTotal > 0 || preorderFlagYes;
    const slipUrl = extractDriveSlipUrl_([cellVal(row, disp, 'slip'), noteText, reference, kdsNoteText, depositStatus]);

    if (existingRowIndexes[bookingCode]) {
      const rowIdxs = existingRowIndexes[bookingCode];
      const firstIdx = rowIdxs[0];
      const currentStatus = String(orderRows[firstIdx - 1][orderMap.status] || '').trim().toLowerCase();
      if (refreshPending && currentStatus === 'pending') {
        const minSpend = guestsNum <= 2 ? 300 : 500;
        const isoVal = parsedDate.iso || today;
        const dmyVal = parsedDate.dmy || isoVal;
        const scheduledFor = reservationScheduledFor_(isoVal, slot);
        const existingMeta = orderMap.bookingMeta != null ? (parseBookingMeta_(orderRows[firstIdx - 1][orderMap.bookingMeta]) || {}) : {};
        const refreshedMeta = Object.assign({}, existingMeta, {
          branch: 'ratch',
          bookingCode: bookingCode,
          iso: isoVal,
          dmy: dmyVal,
          slot: slot,
          guests: guestsNum,
          tables: tablesNum,
          zone: zone,
          special: special,
          preorder: preorder,
          tableOnly: !preorder,
          foodTotal: foodTotal,
          depositAmount: depositAmount,
          reference: reference,
          minSpend: minSpend,
          assignedTable: existingMeta.assignedTable || tableNoText || '',
          sheetRow: i + 1,
          syncedFromSheet: true
        });
        const formattedName = formatReservationGuestName_(name || 'ลูกค้าจองโต๊ะ', phone);
        const summaryLine = formatReservationSummaryItem_(refreshedMeta, items.length);
        const paymentText = preorder
          ? ('จองโต๊ะ + สั่งล่วงหน้า · มัดจำ ฿' + depositAmount + (reference ? ' (' + reference + ')' : ''))
          : ('จองโต๊ะล่วงหน้า · ชำระที่ร้าน (ขั้นต่ำ ฿' + minSpend + ')');
        if (orderMap.name != null) writeColumn_(targetSheet, orderMap.name, rowIdxs.map(r => [r, formattedName]));
        if (orderMap.phone != null) {
          rowIdxs.forEach(r => {
            const pCell = targetSheet.getRange(r, orderMap.phone + 1);
            if (typeof pCell.setNumberFormat === 'function') pCell.setNumberFormat('@');
          });
          writeColumn_(targetSheet, orderMap.phone, rowIdxs.map(r => [r, phone]));
        }
        if (orderMap.payment != null) writeColumn_(targetSheet, orderMap.payment, rowIdxs.map(r => [r, paymentText]));
        if (orderMap.scheduledFor != null) writeColumn_(targetSheet, orderMap.scheduledFor, rowIdxs.map(r => [r, scheduledFor]));
        if (orderMap.bookingMeta != null) writeColumn_(targetSheet, orderMap.bookingMeta, [[firstIdx, JSON.stringify(refreshedMeta)]]);
        if (orderMap.slip != null && slipUrl) writeColumn_(targetSheet, orderMap.slip, [[firstIdx, slipUrl]]);
        if (orderMap.menu != null) {
          const curFirstMenu = String(orderRows[firstIdx - 1][orderMap.menu] || '');
          if (curFirstMenu.indexOf('📅 ') === 0 || /^จองโต๊ะล่วงหน้า\s*\(/.test(curFirstMenu)) {
            writeColumn_(targetSheet, orderMap.menu, [[firstIdx, summaryLine]]);
            if (orderMap.station != null) writeColumn_(targetSheet, orderMap.station, [[firstIdx, 'BAR']]);
          }
        }
        updated++;
        updatedCodes.push(bookingCode);
      } else {
        skipped++;
      }
      continue;
    }

    // ทุกคิวจองเข้าเป็น Pending เสมอ แม้ชีตจองจะเป็น "ยืนยันแล้ว": ใบคิวพิมพ์ได้หลังพนักงานกดยืนยันบน KDS เท่านั้น
    // ถ้าชีตมีเลขคิวอยู่แล้วให้ใช้เลขเดิม
    const sheetQueue = (sheetQueueText + ' ' + kdsNoteText).match(/\b(R-\d{3,})\b/i);

    const rawTs = rMap.timestamp != null ? row[rMap.timestamp] : null;
    const rowTs = rawTs instanceof Date && !isNaN(rawTs.getTime()) ? rawTs : new Date();

    createReservationOrder_(targetSheet, {
      branch: 'ratch',
      bookingCode: bookingCode,
      name: name || 'ลูกค้าจองโต๊ะ',
      phone: phone,
      iso: parsedDate.iso || today,
      dmy: parsedDate.dmy || parsedDate.iso || today,
      slot: slot,
      guests: guestsNum,
      tables: tablesNum,
      zone: zone,
      special: special,
      assignedTable: tableNoText,
      preorder: preorder,
      foodTotal: foodTotal,
      depositAmount: depositAmount,
      reference: reference,
      slipUrl: slipUrl,
      items: items,
      sheetRow: i + 1,
      syncedFromSheet: true
    }, {
      status: 'Pending',
      queueNo: sheetQueue ? sheetQueue[1].toUpperCase() : '',
      timestamp: rowTs
    });

    existingRowIndexes[bookingCode] = [targetSheet.getLastRow()];
    imported++;
    importedCodes.push(bookingCode);
  }
  return {
    status: 'success',
    sheetName: sheetName,
    sheetGid: sheetGid,
    targetSheetName: targetSheet.getName(),
    migrated: migrated.moved,
    imported: imported,
    updated: updated,
    skipped: skipped,
    totalRows: Math.max(0, rsvValues.length - 1),
    importedCodes: importedCodes,
    updatedCodes: updatedCodes,
    headers: rawHeaders,
    headerMap: rMap
  };
}

// อัปเดตสถานะกลับไปยังชีตจองคิว 1T-gB3TEeho61NTtK35bBNTmsML5DL8dm7s956yqu1n8 โดยตรง
function updateReservationSheetRow_(bookingCode, decision, extra) {
  if (!bookingCode) return false;
  try {
    const rsvSheet = getReservationSheet_();
    if (!rsvSheet || rsvSheet.getLastRow() < 2) return false;
    const range = rsvSheet.getDataRange();
    const values = range.getValues();
    const display = range.getDisplayValues();
    const rMap = reservationHeaderMap_(display[0] || []);
    if (rMap.code == null || rMap.status == null) return false;
    const targetCode = String(bookingCode).trim();
    for (let i = values.length - 1; i >= 1; i--) {
      if (String(display[i][rMap.code] || values[i][rMap.code] || '').trim() === targetCode) {
        const rowNum = i + 1;
        const nextStatus = decision === 'confirmed' ? 'ยืนยันแล้ว' : 'ยกเลิก';
        rsvSheet.getRange(rowNum, rMap.status + 1).setValue(nextStatus);
        if (decision === 'confirmed' && rMap.queueNo != null && extra && extra.queueNo) {
          rsvSheet.getRange(rowNum, rMap.queueNo + 1).setValue(extra.queueNo);
        }
        if (decision === 'confirmed' && rMap.tableNo != null && extra && extra.assignedTable) {
          rsvSheet.getRange(rowNum, rMap.tableNo + 1).setValue(extra.assignedTable);
        }
        const noteCol = rMap.kdsNote != null ? rMap.kdsNote : rMap.tableNo;
        if (noteCol != null) {
          const info = decision === 'confirmed'
            ? ('KDS ยืนยันรับ' + (extra && extra.queueNo ? ' · คิว ' + extra.queueNo : '') + (extra && extra.assignedTable ? ' · โต๊ะ ' + extra.assignedTable : ''))
            : ('KDS ยกเลิก' + (extra && extra.reason ? ': ' + extra.reason : ''));
          rsvSheet.getRange(rowNum, noteCol + 1).setValue(info);
        }
        return true;
      }
    }
  } catch (error) {
    console.error('updateReservationSheetRow_ failed for ' + bookingCode + ': ' + error.message);
  }
  return false;
}

// ซิงก์อัตโนมัติแบบ throttled ทุก 15 วินาทีเมื่อ KDS เรียก getOrders (ไม่ล็อกชีตหากไม่มีคิวจองใหม่)
function maybeSyncReservationSheet_(sheet) {
  try {
    if (typeof SpreadsheetApp === 'undefined' || typeof SpreadsheetApp.openById !== 'function') return null;
    if (typeof CacheService !== 'undefined') {
      const cache = CacheService.getScriptCache();
      if (cache.get(RESERVATION_SYNC_CACHE_KEY)) return null;
      cache.put(RESERVATION_SYNC_CACHE_KEY, '1', RESERVATION_SYNC_INTERVAL_SEC);
    }
    const rsvSheet = getReservationSheet_();
    if (!rsvSheet || rsvSheet.getLastRow() < 2) return null;
    return withReservationSyncLock_(4000, () => {
      const res = syncReservationSheet_(sheet);
      if (res && res.imported > 0) SpreadsheetApp.flush();
      return res;
    });
  } catch (error) {
    console.error('maybeSyncReservationSheet_ failed: ' + error.message);
    return { status: 'error', message: error.message };
  }
}

// รันฟังก์ชันนี้ 1 ครั้งจาก Apps Script Editor เพื่อสร้างแผ่นงานแยก (Reservation Queue, Cookie Orders), ย้ายคิวจองออกจาก Orders และซิงก์ข้อมูลล่าสุด
function syncReservationsNow() {
  const setupRes = setupChannelSheets();
  const sheet = getSheet();
  try {
    const props = PropertiesService.getScriptProperties();
    const id = String(props.getProperty(RESERVATION_SHEET_ID_PROPERTY) || RESERVATION_SHEET_ID_DEFAULT).trim();
    const tabs = SpreadsheetApp.openById(id).getSheets().map(s => ({
      name: s.getName(),
      gid: s.getSheetId(),
      type: typeof s.getType === 'function' ? String(s.getType()) : 'GRID'
    }));
    console.log('Available tabs in reservation spreadsheet: ' + JSON.stringify(tabs));
  } catch (e) { /* ignore tab listing error */ }
  const res = syncReservationSheet_(sheet, { refreshPending: true });
  res.channels = setupRes.channels;
  SpreadsheetApp.flush();
  console.log('Reservation sync result: ' + JSON.stringify(res));
  return res;
}

function orderItems_(data) {
  if (Array.isArray(data.items) && data.items.length) {
    return data.items.map(item => {
      const name = String(item && (item.name || item.menu) || '').trim();
      const quantity = Number(item && (item.quantity == null ? item.qty : item.quantity));
      if (!name || !Number.isInteger(quantity) || quantity < 1) {
        throw new Error('Each item needs a name and a positive whole-number quantity');
      }
      const note = String(item.note || '').trim();
      const station = normalizeStation_(item.station);
      return { name: name + (note ? ' [' + note + ']' : ''), quantity: quantity, station: station };
    });
  }
  const menu = String(data.menu || '').trim();
  if (!menu) throw new Error('Order menu is required');
  return [{ name: menu, quantity: '', station: normalizeStation_(data.station) }];
}

function slipFolder_() {
  const folders = DriveApp.getFoldersByName(SLIP_FOLDER_NAME);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(SLIP_FOLDER_NAME);
}

// ข้อความในคอลัมน์ Slip เมื่อบันทึกรูปลง Drive ไม่สำเร็จ — ออร์เดอร์ยังเข้าระบบ พนักงานตรวจสลิปจากมือถือลูกค้าแทน
const SLIP_SAVE_FAILED = 'SLIP NOT SAVED - ตรวจสลิปจากลูกค้า';

// Run once from the Apps Script editor (select authorizeDrive ▶ Run) to grant Drive access
// for saving payment slips, then Deploy → Manage deployments → Edit → New version.
function authorizeDrive() {
  const folder = slipFolder_();
  console.log('Drive access OK. Slip folder: ' + folder.getUrl());
  return folder.getUrl();
}

// บันทึกรูปสลิป (base64) ลง Drive แล้วคืนลิงก์ — ถ้าไม่มีสลิปคืนค่าว่าง
// รูปผิดประเภท/ใหญ่เกิน ยังปฏิเสธออร์เดอร์ แต่ถ้า Drive ใช้ไม่ได้ (สิทธิ์/โควตา/ล่ม) ออร์เดอร์ต้องเข้าระบบเสมอ
function saveSlip_(slip, orderId) {
  if (!slip || !slip.data) return '';
  const mime = String(slip.mime || 'image/jpeg').toLowerCase();
  if (SLIP_MIME_TYPES.indexOf(mime) < 0) throw new Error('Slip must be a JPEG, PNG or WebP image');
  const bytes = Utilities.base64Decode(String(slip.data).replace(/^data:[^,]*,/, ''));
  if (!bytes || !bytes.length) throw new Error('Slip image is empty');
  if (bytes.length > SLIP_MAX_BYTES) throw new Error('Slip image is larger than 5 MB');
  const ext = mime === 'image/png' ? '.png' : (mime === 'image/webp' ? '.webp' : '.jpg');
  const safeId = String(orderId || 'slip-' + Date.now()).replace(/[^\w.-]/g, '_');
  const blob = Utilities.newBlob(bytes, mime, safeId + ext);
  try {
    return slipFolder_().createFile(blob).getUrl();
  } catch (error) {
    console.error('Slip upload failed for ' + safeId + ': ' + error.message);
    return SLIP_SAVE_FAILED;
  }
}

// ===== เปิด/ปิดรับ Hotel Order =====
function hotelIntakeCache_() {
  return typeof CacheService === 'undefined' ? null : CacheService.getScriptCache();
}

// fresh = true: อ่านค่าจริงเสมอ (ใช้ตอนรับออเดอร์และตอนกดปุ่ม) ส่วนหน้าจอที่ถามบ่อยอ่านจาก cache
// อ่านค่าไม่ได้ให้ถือว่าเปิดรับ เพราะ KDS ทั้งจอและการรับออเดอร์ต้องไม่ล่มเพราะปุ่มนี้
function hotelIntakeState_(fresh) {
  try {
    const cache = hotelIntakeCache_();
    let raw = cache && !fresh ? cache.get(HOTEL_INTAKE_CACHE_KEY) : null;
    if (!raw) {
      raw = PropertiesService.getScriptProperties().getProperty(HOTEL_INTAKE_PROPERTY) || '{"open":true}';
      if (cache) cache.put(HOTEL_INTAKE_CACHE_KEY, raw, HOTEL_INTAKE_CACHE_SEC);
    }
    const saved = JSON.parse(raw);
    const closedAtMs = Date.parse(String(saved && saved.closedAt || ''));
    if (!saved || saved.open !== false || isNaN(closedAtMs)) return { open: true };
    return { open: false, closedAtMs: closedAtMs, reason: String(saved.reason || ''), by: String(saved.by || '') };
  } catch (error) {
    console.error('Cannot read ' + HOTEL_INTAKE_PROPERTY + ': ' + error.message);
    return { open: true };
  }
}

function readUnavailableMenuIds_(fresh) {
  if (typeof unavailableMenuIds_ === 'function') return unavailableMenuIds_(fresh);
  try {
    const cache = typeof CacheService === 'undefined' ? null : CacheService.getScriptCache();
    let raw = cache && !fresh ? cache.get(ORDER_MENU_UNAVAILABLE_CACHE_KEY) : null;
    if (!raw && typeof PropertiesService !== 'undefined') {
      raw = PropertiesService.getScriptProperties().getProperty(ORDER_MENU_UNAVAILABLE_PROPERTY);
      if (raw && cache) cache.put(ORDER_MENU_UNAVAILABLE_CACHE_KEY, raw, ORDER_MENU_UNAVAILABLE_CACHE_SEC);
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.ids) ? parsed.ids : []);
    const seen = Object.create(null);
    return list.map(v => String(v || '').trim()).filter(id => id && !seen[id] && (seen[id] = true)).sort();
  } catch (error) {
    console.error('Cannot read ' + ORDER_MENU_UNAVAILABLE_PROPERTY + ': ' + error.message);
    return [];
  }
}

function bangkokMinutesAt_(ms) {
  const bkk = new Date((ms == null ? Date.now() : ms) + 7 * 3600000);
  return bkk.getUTCHours() * 60 + bkk.getUTCMinutes();
}

function orderingHoursState_(nowMs) {
  const min = bangkokMinutesAt_(nowMs);
  if (min >= ORDERING_HOURS_OPEN_MIN && min < ORDERING_HOURS_CLOSE_MIN) return 'open';
  return 'closed';
}

function getAfterHoursSlipsSheet_(create) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(AFTER_HOURS_SLIPS_SHEET_NAME);
  if (!sheet && create && typeof ss.insertSheet === 'function') {
    sheet = ss.insertSheet(AFTER_HOURS_SLIPS_SHEET_NAME);
  }
  if (create && sheet) {
    const width = Math.max(sheet.getLastColumn(), 1);
    const current = sheet.getLastRow() === 0 ? [] : sheet.getRange(1, 1, 1, width).getDisplayValues()[0];
    if (AFTER_HOURS_SLIPS_HEADERS.some((label, i) => current[i] !== label)) {
      sheet.getRange(1, 1, 1, AFTER_HOURS_SLIPS_HEADERS.length).setValues([AFTER_HOURS_SLIPS_HEADERS]);
    }
  }
  return sheet;
}

function recordAfterHoursSlip_(data, defaultNote) {
  const room = String(data.roomNumber || data.room || '').trim();
  if (!room) throw new Error('Room is required');
  const hasSlip = !!((data.slip && data.slip.data) || safeDriveSlipUrl_(data.slipUrl));
  if (!hasSlip) throw new Error('Payment slip image is required');
  const reportId = String(data.reportId || data.orderId || ('AH-' + Date.now())).trim();
  const sheet = getAfterHoursSlipsSheet_(true);
  if (sheet.getLastRow() >= 2) {
    const existing = sheet.getDataRange().getValues();
    for (let i = 1; i < existing.length; i++) {
      if (String(existing[i][1] || '').trim() === reportId) {
        return json({ status: 'success', afterHoursSlip: true, reportId: reportId, duplicate: true });
      }
    }
  }
  const externalSlipUrl = safeDriveSlipUrl_(data.slipUrl);
  const slipUrl = externalSlipUrl || saveSlip_(data.slip, reportId);
  const slipState = !slipUrl ? 'none' : (slipUrl === SLIP_SAVE_FAILED ? 'failed' : 'saved');
  let itemsText = String(data.menu || '').trim();
  if (!itemsText && Array.isArray(data.items) && data.items.length) {
    itemsText = data.items.map(it => {
      const n = String((it && (it.name || it.menu)) || '').trim();
      const q = Number(it && (it.quantity == null ? it.qty : it.quantity)) || 1;
      const note = String((it && it.note) || '').trim();
      return n ? (n + ' (x' + q + ')' + (note ? ' [' + note + ']' : '')) : '';
    }).filter(Boolean).join('\n');
  }
  const amount = moneyNumber_(data.price);
  const note = String(data.note || defaultNote || 'ลูกค้าโอนเงินตอนร้านปิดแล้ว').trim().slice(0, 200);
  const rowNum = sheet.getLastRow() + 1;
  const maxRows = sheet.getMaxRows();
  if (rowNum > maxRows) sheet.insertRowsAfter(maxRows, rowNum - maxRows);
  const phoneRange = sheet.getRange(rowNum, 5, 1, 1);
  if (typeof phoneRange.setNumberFormat === 'function') phoneRange.setNumberFormat('@');
  sheet.getRange(rowNum, 1, 1, AFTER_HOURS_SLIPS_HEADERS.length).setValues([[
    new Date(), reportId, room, String(data.name || '').trim(), String(data.phone || '').trim(),
    itemsText, amount == null ? '' : amount, slipUrl, note, 'Pending', '', '', ''
  ]]);
  return json({
    status: 'success',
    afterHoursSlip: true,
    reportId: reportId,
    slip: slipState,
    message: 'ร้านปิดแล้ว ระบบบันทึกสลิปไว้ให้พนักงานติดต่อกลับเพื่อดำเนินการคืนเงินหรือจัดส่งในรอบถัดไปเรียบร้อยแล้ว'
  });
}

function listPendingAfterHoursSlips_() {
  try {
    const sheet = getAfterHoursSlipsSheet_(false);
    if (!sheet || sheet.getLastRow() < 2) return [];
    const range = sheet.getDataRange();
    const values = range.getValues();
    const display = range.getDisplayValues();
    const out = [];
    for (let i = 1; i < values.length; i++) {
      const status = String(values[i][9] || '').trim().toLowerCase();
      if (status && status !== 'pending') continue;
      const ts = values[i][0];
      out.push({
        rowIndex: i + 1,
        timestamp: display[i][0] || '',
        createdAt: timestampMs_(ts) == null ? '' : new Date(timestampMs_(ts)).toISOString(),
        reportId: String(display[i][1] || values[i][1] || '').trim(),
        room: String(display[i][2] || '').trim(),
        name: String(display[i][3] || '').trim(),
        phone: String(display[i][4] || '').trim(),
        items: String(display[i][5] || '').trim(),
        amount: display[i][6] || '',
        slip: String(values[i][7] || '').trim(),
        note: String(display[i][8] || '').trim(),
        status: 'Pending'
      });
    }
    return out;
  } catch (error) {
    console.error('listPendingAfterHoursSlips_ failed: ' + error.message);
    return [];
  }
}

function resolveAfterHoursSlip_(data) {
  const reportId = String(data.reportId || '').trim();
  if (!reportId) throw new Error('Report ID is required');
  const resolution = String(data.resolution || 'ดำเนินการแล้ว').trim().slice(0, 200);
  const resolvedBy = String(data.resolvedBy || data.by || 'KDS').trim().slice(0, 80);
  const sheet = getAfterHoursSlipsSheet_(false);
  if (!sheet || sheet.getLastRow() < 2) throw new Error('After-hours slip report was not found');
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][1] || '').trim() === reportId) {
      const rowNum = i + 1;
      sheet.getRange(rowNum, 10, 1, 4).setValues([['Resolved', new Date(), resolvedBy, resolution]]);
      return json({ status: 'success', reportId: reportId, resolution: resolution });
    }
  }
  throw new Error('After-hours slip report was not found');
}

// สำหรับเว็บแขก: ไม่ส่งเหตุผลและชื่อผู้ปิดออกไป และส่งเวลาที่เหลือแทนเวลาจริงเพราะนาฬิกามือถือแขกอาจไม่ตรง
function hotelIntakeForGuest_() {
  const state = hotelIntakeState_();
  let todayClosed = false;
  try { todayClosed = !!dailyClosingRecord_(todayDateKey_()); } catch (e) { todayClosed = false; }
  const unavailableMenuIds = readUnavailableMenuIds_(false);
  const serverNowMs = Date.now();
  const scheduledClosed = orderingHoursState_(serverNowMs) !== 'open';
  if (state.open || scheduledClosed) {
    return {
      open: !scheduledClosed && state.open,
      scheduledClosed: scheduledClosed,
      serverNowMs: serverNowMs,
      graceSecondsLeft: 0,
      todayClosed: todayClosed,
      unavailableMenuIds: unavailableMenuIds,
      afterHoursGraceMinutes: 0
    };
  }
  const leftMs = state.closedAtMs + HOTEL_INTAKE_GRACE_MS - Date.now();
  return {
    open: false,
    scheduledClosed: false,
    serverNowMs: serverNowMs,
    graceSecondsLeft: Math.max(0, Math.ceil(leftMs / 1000)),
    todayClosed: todayClosed,
    unavailableMenuIds: unavailableMenuIds,
    afterHoursGraceMinutes: ORDERING_HOURS_GRACE_MIN
  };
}

function hotelIntakeForKds_() {
  const state = hotelIntakeState_();
  if (orderingHoursState_(Date.now()) !== 'open') {
    return { open: false, scheduledClosed: true, closedAt: '', graceEndsAt: '',
      reason: 'นอกเวลารับออเดอร์โรงแรม 11:00–21:00 น. ไม่มีช่วงผ่อนผัน', by: '', reasonOptions: HOTEL_INTAKE_REASON_OPTIONS };
  }
  return {
    open: state.open,
    closedAt: state.open ? '' : new Date(state.closedAtMs).toISOString(),
    graceEndsAt: state.open ? '' : new Date(state.closedAtMs + HOTEL_INTAKE_GRACE_MS).toISOString(),
    reason: state.open ? '' : state.reason,
    by: state.open ? '' : state.by,
    reasonOptions: HOTEL_INTAKE_REASON_OPTIONS
  };
}

function logHotelIntake_(open, reason, by, screen) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(HOTEL_INTAKE_LOG_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(HOTEL_INTAKE_LOG_SHEET_NAME);
    sheet.appendRow(HOTEL_INTAKE_LOG_HEADERS);
  }
  sheet.appendRow([new Date(), open ? 'เปิดรับ' : 'ปิดรับ', reason, by, screen]);
}

// ต้องผ่านรหัสหัวหน้างานใน doPost ก่อน และทำงานใต้ lock เดียวกับการรับออเดอร์
function setHotelIntake_(data) {
  if (typeof data.open !== 'boolean') throw new Error('Hotel intake "open" must be true or false');
  if (data.open && orderingHoursState_(Date.now()) !== 'open') return json({ status: 'error', code: 'hours_closed', message: 'เปิดรับออเดอร์โรงแรมได้เฉพาะ 11:00–21:00 น.', hotelIntake: hotelIntakeForKds_() });
  const by = String(data.supervisorName || '').trim().slice(0, 80);
  if (by.length < 2) throw new Error('Supervisor name is required');
  const reason = data.open ? '' : String(data.reason || '').trim().slice(0, 200);
  if (!data.open && reason.length < 2) throw new Error('Hotel intake pause reason is required');

  // สองจอกดพร้อมกัน: จอที่สองไม่เปลี่ยนอะไร เวลาผ่อนผัน 10 นาทีจึงไม่ถูกยืดออก
  const changed = hotelIntakeState_(true).open !== data.open;
  if (changed) {
    const next = JSON.stringify(
      data.open ? { open: true } : { open: false, closedAt: new Date().toISOString(), reason: reason, by: by }
    );
    PropertiesService.getScriptProperties().setProperty(HOTEL_INTAKE_PROPERTY, next);
    const cache = hotelIntakeCache_();
    if (cache) cache.put(HOTEL_INTAKE_CACHE_KEY, next, HOTEL_INTAKE_CACHE_SEC);
    try {
      logHotelIntake_(data.open, reason, by, String(data.screen || '').trim().slice(0, 40));
    } catch (error) {
      console.error('Hotel intake log failed: ' + error.message);
    }
  }
  return json({ status: 'success', changed: changed, hotelIntake: hotelIntakeForKds_() });
}

function appendOrder_(sheet, data, options) {
  const config = options || {};
  const source = normalizeSource_(config.source || data.source || 'HOTEL');
  const isDirectHotelGuest = source === 'HOTEL' && !config.historical && !config.staffManual;
  const hasSlip = !!((data.slip && data.slip.data) || safeDriveSlipUrl_(data.slipUrl));
  // แยกแผ่นงานอัตโนมัติตาม Source: HOTEL -> Orders, RESERVATION -> Reservation Queue, COOKIE -> Cookie Orders, ฯลฯ
  const targetSheet = source === 'HOTEL' ? sheet : (getSourceSheet_(source, true, sheet) || sheet);
  const scheduledFor = String(config.scheduledFor != null ? config.scheduledFor : (data.scheduledFor || '')).trim();
  const scheduledDate = scheduledFor.slice(0, 10);
  const isFutureBooking = (source === 'RESERVATION' || source === 'COOKIE') && validDateKey_(scheduledDate) && scheduledDate > todayDateKey_();
  if (!config.historical && !isFutureBooking && dailyClosingRecord_(todayDateKey_())) {
    if (isDirectHotelGuest && hasSlip) {
      return recordAfterHoursSlip_(data, 'ลูกค้าโอนเงินหลังปิดรอบการขาย');
    }
    throw new Error('Sales for today are closed; new orders are not being accepted');
  }
  const items = orderItems_(data);
  const map = headerMap_(targetSheet);
  const orderId = String(data.orderId || Utilities.getUuid());
  if (map.orderId != null && columnValues_(targetSheet, map.orderId).some(value => String(value || '') === orderId)) {
    return json({ status: 'success', orderId: orderId, source: source, sheetName: targetSheet.getName(), duplicate: true });
  }

  // เช็กหลังตรวจออเดอร์ซ้ำ: ออเดอร์ที่รับไปแล้วแต่มือถือแขกส่งซ้ำต้องได้คำตอบว่าสำเร็จ แม้เพิ่งกดปิดรับ
  let paidBeforePause = false;
  let paidAfterClose = false;
  let hasUnavailableItems = false;
  let unavailableItemIds = [];
  // Server clock is authoritative; guest flags and saved checkout pages cannot bypass the cutoff.
  if (source === 'HOTEL' && !config.historical && orderingHoursState_(Date.now()) !== 'open') {
    if (isDirectHotelGuest && hasSlip) return recordAfterHoursSlip_(data, 'ลูกค้าโอนเงินนอกเวลาทำการ — ไม่ใช่ออเดอร์');
    return json({
      status: 'error', code: 'hours_closed',
      message: 'นอกเวลาทำการรับออร์เดอร์ (11:00 – 21:00 น.) / Outside ordering hours (11:00 – 21:00)'
    });
  }
  if (isDirectHotelGuest) {
    const intake = hotelIntakeState_(true);
    if (!intake.open) {
      if (!hasSlip || Date.now() >= intake.closedAtMs + HOTEL_INTAKE_GRACE_MS) {
        return json({
          status: 'error', code: 'intake_closed',
          message: 'พักรับออเดอร์ชั่วคราว / In-room ordering is paused',
          hotelIntake: hotelIntakeForGuest_()
        });
      }
      paidBeforePause = true;
    }

    const lockedIds = readUnavailableMenuIds_(true);
    if (lockedIds.length && Array.isArray(data.items)) {
      const seenLocked = Object.create(null);
      const matched = [];
      data.items.forEach(it => {
        const id = String((it && it.id) || '').trim();
        if (id && lockedIds.indexOf(id) >= 0 && !seenLocked[id]) {
          seenLocked[id] = true;
          matched.push(id);
        }
      });
      if (matched.length) {
        if (!hasSlip) {
          return json({
            status: 'error',
            code: 'items_unavailable',
            message: 'บางรายการหมดชั่วคราว กรุณาเปลี่ยนเมนู / Some items are temporarily sold out',
            unavailableIds: matched,
            unavailableMenuIds: lockedIds
          });
        }
        hasUnavailableItems = true;
        unavailableItemIds = matched;
      }
    }
  }

  const now = config.timestamp || new Date();
  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const room = String(data.roomNumber || data.room || '').trim();
  const name = String(data.name || '').trim();
  const phone = String(data.phone || '').trim();
  if (!room) throw new Error('Room is required');
  const bill = orderBill_(data, now);
  if (bill && bill.mode !== 'plus') console.warn('Order ' + orderId + ' pricing mode: ' + bill.mode + ' (price ' + data.price + ')');
  const externalSlipUrl = safeDriveSlipUrl_(data.slipUrl);
  const slipUrl = externalSlipUrl || saveSlip_(data.slip, orderId);
  const slipState = !slipUrl ? 'none' : (slipUrl === SLIP_SAVE_FAILED ? 'failed' : 'saved');
  const baseMeta = parseBookingMeta_(config.bookingMeta != null ? config.bookingMeta : data.bookingMeta) || {};
  if (paidBeforePause) baseMeta.paidBeforePause = true;
  if (paidAfterClose) baseMeta.paidAfterClose = true;
  if (hasUnavailableItems) {
    baseMeta.hasUnavailableItems = true;
    baseMeta.unavailableItemIds = unavailableItemIds;
  }
  const bookingMetaText = Object.keys(baseMeta).length ? JSON.stringify(baseMeta) : '';
  const initialQueueNo = String(config.queueNo || '').trim();
  const initialAcceptedAt = String(config.acceptedAt || '').trim();

  const width = targetSheet.getLastColumn();
  const rows = items.map((item, index) => {
    const row = new Array(width).fill('');
    row[map.timestamp] = now;
    row[map.time] = Utilities.formatDate(now, timezone, 'HH:mm');
    row[map.room] = room;
    row[map.name] = name;
    if (map.phone != null) row[map.phone] = phone;
    row[map.menu] = item.name;
    row[map.quantity] = item.quantity;
    row[map.price] = index === 0 ? (data.price == null ? '' : data.price) : '';
    row[map.status] = config.status || 'Pending';
    row[map.payment] = String(data.payment || data.paymentMethod || '');
    row[map.orderId] = orderId;
    row[map.cancelReason] = '';
    if (map.slip != null) row[map.slip] = index === 0 ? slipUrl : '';
    if (map.station != null) row[map.station] = item.station || '';
    if (map.subtotal != null) row[map.subtotal] = index === 0 && bill ? satangToBaht_(bill.subtotal) : '';
    if (map.serviceCharge != null) row[map.serviceCharge] = index === 0 && bill ? satangToBaht_(bill.serviceCharge) : '';
    if (map.vat != null) row[map.vat] = index === 0 && bill ? satangToBaht_(bill.vat) : '';
    if (map.source != null) row[map.source] = source;
    if (map.queueNo != null) row[map.queueNo] = initialQueueNo;
    if (map.scheduledFor != null) row[map.scheduledFor] = scheduledFor;
    if (map.bookingMeta != null) row[map.bookingMeta] = index === 0 ? bookingMetaText : '';
    if (map.acceptedAt != null) row[map.acceptedAt] = initialAcceptedAt;
    return row;
  });
  const firstRow = targetSheet.getLastRow() + 1;
  const maxRows = targetSheet.getMaxRows();
  const extraRows = firstRow + rows.length - 1 - maxRows;
  if (extraRows > 0) targetSheet.insertRowsAfter(maxRows, extraRows);
  // คงเลข 0 นำหน้าเบอร์โทร (เช่น 0910387292) ไม่ให้ Google Sheets ตัดศูนย์ทิ้ง
  if (map.phone != null) {
    const phoneRange = targetSheet.getRange(firstRow, map.phone + 1, rows.length, 1);
    if (typeof phoneRange.setNumberFormat === 'function') phoneRange.setNumberFormat('@');
  }
  targetSheet.getRange(firstRow, 1, rows.length, width).setValues(rows);
  return json({
    status: 'success', orderId: orderId, source: source, sheetName: targetSheet.getName(), slip: slipState,
    queueNo: initialQueueNo, orderStatus: config.status || 'Pending',
    paidAfterClose: paidAfterClose, hasUnavailableItems: hasUnavailableItems,
    bill: bill ? {
      subtotal: satangToBaht_(bill.subtotal), serviceCharge: satangToBaht_(bill.serviceCharge),
      vat: satangToBaht_(bill.vat), total: satangToBaht_(bill.total),
      serviceChargePercent: bill.serviceChargePercent, mode: bill.mode
    } : null
  });
}

// รับคำขอจองโต๊ะ/จองคิว (+ สั่งอาหารล่วงหน้าถ้ามี) จาก mana-booking เฉพาะสาขารัชโยธิน
function createReservationOrder_(sheet, data, appendOptions) {
  const branch = String(data.branch || '').trim().toLowerCase();
  if (branch !== 'ratch' && branch !== 'ratchayothin') {
    throw new Error('Only Ratchayothin reservations are routed to this KDS');
  }
  const bookingCode = String(data.bookingCode || data.orderId || '').trim();
  if (!bookingCode) throw new Error('Booking code is required');

  const guests = Math.max(1, parseInt(data.guests, 10) || 1);
  const tables = Math.max(1, parseInt(data.tables, 10) || Math.ceil(guests / 4));
  const when = normalizeReservationMeta_({ iso: String(data.iso || '').trim(), dmy: String(data.dmy || '').trim(), slot: data.slot });
  const iso = when.iso, dmy = when.dmy, slot = when.slot;
  const scheduledFor = reservationScheduledFor_(iso, slot);
  const preorder = data.preorder === true || data.preorder === 'true';
  const foodTotal = Number(data.foodTotal) || 0;
  const depositAmount = Number(data.depositAmount != null ? data.depositAmount : data.amount) || 0;
  const minSpend = Number(data.minSpend) || (guests <= 2 ? 300 : 500);
  const reference = String(data.reference || '').trim();
  const special = String(data.special || '').trim();
  const zone = String(data.zone || 'ห้องแอร์').trim();

  let foodItems = [];
  if (preorder && Array.isArray(data.items) && data.items.length) {
    foodItems = data.items.map(it => ({
      name: String(it.name || '').trim(),
      quantity: Math.max(1, parseInt(it.quantity == null ? it.qty : it.quantity, 10) || 1),
      price: Number(it.price) || 0,
      note: String(it.note || '').trim(),
      station: normalizeStation_(it.station)
    })).filter(it => it.name);
  }

  const payment = preorder
    ? ('จองโต๊ะ + สั่งล่วงหน้า · มัดจำ ฿' + depositAmount + (reference ? ' (' + reference + ')' : ''))
    : ('จองโต๊ะล่วงหน้า · ชำระที่ร้าน (ขั้นต่ำ ฿' + minSpend + ')');

  const meta = {
    branch: 'ratch',
    bookingCode: bookingCode,
    iso: iso,
    dmy: dmy,
    slot: slot,
    guests: guests,
    tables: tables,
    zone: zone,
    special: special,
    preorder: preorder,
    tableOnly: !preorder,
    foodTotal: foodTotal,
    depositAmount: depositAmount,
    reference: reference,
    minSpend: minSpend,
    assignedTable: String(data.assignedTable || '').trim(),
    sheetRow: data.sheetRow || null,
    syncedFromSheet: !!data.syncedFromSheet
  };

  // แถวสรุปข้อมูลการจองครบ 4 ส่วน — ผูก Station เป็น BAR เพื่อให้ใบคิวออกที่ Bar Station
  const summaryItem = {
    name: formatReservationSummaryItem_(meta, foodItems.length),
    quantity: 1,
    price: 0,
    station: 'BAR'
  };
  const items = foodItems.length ? [summaryItem].concat(foodItems) : [summaryItem];
  const guestName = String(data.name || '').trim();
  const guestPhone = String(data.phone || '').trim();

  return appendOrder_(sheet, {
    orderId: bookingCode,
    roomNumber: 'จอง ' + bookingCode,
    name: formatReservationGuestName_(guestName, guestPhone),
    phone: guestPhone,
    items: items,
    price: preorder ? foodTotal : 0,
    payment: payment,
    slip: data.slip || null,
    slipUrl: data.slipUrl || '',
    source: 'RESERVATION',
    scheduledFor: scheduledFor,
    bookingMeta: meta
  }, Object.assign({
    source: 'RESERVATION',
    scheduledFor: scheduledFor,
    bookingMeta: meta
  }, appendOptions || {}));
}

// รับออเดอร์ Cookie (แผ่นงาน Cookie Orders) หรือช่องทางใหม่อื่นๆ ในอนาคตที่ลงทะเบียนใน ORDER_SOURCE_REGISTRY / EXTRA_ORDER_SOURCES_JSON
function createChannelOrder_(sheet, data, appendOptions) {
  const reg = getOrderSourceRegistry_();
  const rawSource = String((appendOptions && appendOptions.source) || data.source || 'COOKIE').trim().toUpperCase();
  if (!reg[rawSource]) {
    throw new Error('Unknown order channel source: ' + rawSource);
  }
  const cfg = reg[rawSource];
  const orderId = String(data.orderId || data.code || (cfg.queuePrefix + '-' + Date.now())).trim();
  const guestName = String(data.name || '').trim();
  const guestPhone = String(data.phone || '').trim();
  const pickupDate = String(data.pickupDate || data.iso || '').trim();
  const pickupSlot = String(data.pickupSlot || data.slot || '').trim();
  const scheduledFor = String(data.scheduledFor || (pickupDate ? (pickupDate + (pickupSlot ? ' ' + pickupSlot : '')) : pickupSlot)).trim();
  const defaultStation = rawSource === 'COOKIE' ? 'BAR' : '';
  const items = Array.isArray(data.items) && data.items.length
    ? data.items.map(it => ({
      name: String(it && (it.name || it.menu) || '').trim(),
      quantity: Math.max(1, parseInt(it && (it.quantity == null ? it.qty : it.quantity), 10) || 1),
      price: Number(it && it.price) || 0,
      note: String(it && it.note || '').trim(),
      station: normalizeStation_(it && it.station) || defaultStation
    })).filter(it => it.name)
    : [];
  if (!items.length && !String(data.menu || '').trim()) {
    throw new Error('Channel order needs at least one item');
  }
  const meta = Object.assign({
    channel: rawSource,
    branch: String(data.branch || data.branchId || 'ratch').trim(),
    pickupDate: pickupDate,
    pickupSlot: pickupSlot,
    fulfillment: String(data.fulfillment || 'pickup').trim(),
    line: String(data.line || '').trim(),
    note: String(data.note || '').trim()
  }, data.bookingMeta && typeof data.bookingMeta === 'object' ? data.bookingMeta : {});
  const roomLabel = String(data.roomNumber || data.room || ((rawSource === 'COOKIE' ? 'Cookie ' : (cfg.label + ' ')) + orderId)).trim();
  const total = data.price != null ? data.price : (data.total != null ? data.total : items.reduce((s, i) => s + i.price * i.quantity, 0));

  return appendOrder_(sheet, {
    orderId: orderId,
    roomNumber: roomLabel,
    name: formatReservationGuestName_(guestName, guestPhone),
    phone: guestPhone,
    items: items.length ? items : undefined,
    menu: items.length ? undefined : data.menu,
    price: total,
    payment: String(data.payment || data.paymentMethod || (rawSource === 'COOKIE' ? 'Cookie Pre-order' : cfg.label)),
    slip: data.slip || null,
    slipUrl: data.slipUrl || '',
    source: rawSource,
    scheduledFor: scheduledFor,
    bookingMeta: meta
  }, Object.assign({
    source: rawSource,
    scheduledFor: scheduledFor,
    bookingMeta: meta
  }, appendOptions || {}));
}

function requireDeveloperCredentials_(data) {
  const properties = PropertiesService.getScriptProperties();
  const user = properties.getProperty('DEV_USER');
  const pass = properties.getProperty('DEV_PASS');
  if (!user || !pass) throw new Error('Developer credentials are not configured');
  if (String(data.user || '') !== user || String(data.pass || '') !== pass) {
    throw new Error('unauthorized');
  }
}

function appendHistoricalOrder_(sheet, data) {
  requireDeveloperCredentials_(data);
  const occurredAt = new Date(String(data.occurredAt || ''));
  if (isNaN(occurredAt.getTime())) throw new Error('A valid order date and time are required');
  if (occurredAt.getTime() > Date.now()) throw new Error('Historical order date and time cannot be in the future');

  const room = String(data.roomNumber || data.room || '').trim();
  const phone = String(data.phone || '').trim();
  const payment = String(data.payment || data.paymentMethod || '').trim();
  if (!room) throw new Error('Room is required');
  if (!phone) throw new Error('Phone is required');
  if (!payment) throw new Error('Payment method is required');
  if (data.status !== 'Completed' && data.status !== 'Pending') {
    throw new Error('Historical order status must be Completed or Pending');
  }

  orderItems_(data);
  if (!Array.isArray(data.items) || !data.items.length) {
    throw new Error('Historical orders need at least one menu item');
  }
  const amount = moneyNumber_(data.price);
  if (amount == null || amount < 0) throw new Error('A valid order total is required');
  data.items.forEach(item => {
    const price = moneyNumber_(item && item.price);
    if (price == null || price < 0) throw new Error('Each historical menu item needs a valid price');
  });
  // ยอมรับทั้งยอด ++ (รวม SC 10% + VAT 7%) และยอดราคาเมนูล้วน (ออร์เดอร์ก่อนเริ่มเก็บ SC/VAT)
  const bill = orderBill_(data, occurredAt);
  if (!bill || bill.mode === 'derived') throw new Error('Order total does not match the menu items');

  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const orderDate = dateKey_(occurredAt, timezone);
  if (dailyClosingRecord_(orderDate)) {
    throw new Error('Sales for the selected date are closed');
  }
  return appendOrder_(sheet, data, {
    historical: true,
    timestamp: occurredAt,
    status: data.status
  });
}

function getOrders_(sheet, options) {
  const opts = options || {};
  const filterSource = opts.source ? normalizeSource_(opts.source) : '';
  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const nowMs = Date.now();
  const grouped = {};
  const registry = getOrderSourceRegistry_();
  const targets = filterSource
    ? [{ sheet: getSourceSheet_(filterSource, false, sheet), defaultSource: filterSource }].filter(t => t.sheet)
    : getAllOrderSheets_(sheet);

  targets.forEach(entry => {
    const tab = entry.sheet;
    if (!tab || tab.getLastRow() < 2) return;
    const tabName = typeof tab.getName === 'function' ? tab.getName() : '';
    const range = tab.getDataRange();
    const data = range.getValues();
    const display = range.getDisplayValues();
    const map = mapHeaders_(display[0] || []);
    if (map.menu == null) return;

    for (let i = 1; i < data.length; i++) {
      const row = data[i], shown = display[i];
      if (!String(shown[map.menu] || '').trim()) continue;
      const orderId = map.orderId == null ? '' : String(row[map.orderId] || '');
      const key = orderId ? (tabName + '|' + orderId) : (tabName + '|legacy-row-' + (i + 1));
      let order = grouped[key];
      if (!order) {
        const timestamp = row[map.timestamp];
        const source = map.source == null || !row[map.source] ? entry.defaultSource : normalizeSource_(row[map.source], registry);
        const bookingMeta = map.bookingMeta == null ? null : parseBookingMeta_(row[map.bookingMeta]);
        order = grouped[key] = {
          orderId: orderId,
          sheetName: tabName,
          timestamp: shown[map.timestamp] || '',
          createdAt: timestampMs_(timestamp) == null ? '' : new Date(timestampMs_(timestamp)).toISOString(),
          time: map.time == null ? formatTime_(timestamp, timezone) : shown[map.time],
          room: shown[map.room] || '',
          name: map.name == null ? '' : shown[map.name],
          phone: map.phone == null ? '' : shown[map.phone],
          price: shown[map.price] || '',
          status: shown[map.status] || '',
          payment: map.payment == null ? '' : shown[map.payment],
          cancelReason: map.cancelReason == null ? '' : shown[map.cancelReason],
          slip: map.slip == null ? '' : String(row[map.slip] || ''),
          printed: map.printed == null ? '' : String(row[map.printed] || ''),
          subtotal: map.subtotal == null ? '' : shown[map.subtotal],
          serviceCharge: map.serviceCharge == null ? '' : shown[map.serviceCharge],
          vat: map.vat == null ? '' : shown[map.vat],
          source: source,
          queueNo: map.queueNo == null ? '' : String(row[map.queueNo] || '').trim(),
          scheduledFor: map.scheduledFor == null ? '' : scheduledText_(row[map.scheduledFor]),
          bookingMeta: bookingMeta,
          acceptedAt: map.acceptedAt == null ? '' : String(shown[map.acceptedAt] || '').trim(),
          rowIndex: i + 1,
          rowIndexes: [],
          items: []
        };
      }
      const rawQuantity = map.quantity == null ? '' : row[map.quantity];
      const quantity = rawQuantity === '' ? '' : Number(rawQuantity);
      const item = {
        name: shown[map.menu],
        quantity: quantity,
        rowIndex: i + 1,
        status: String(row[map.status] || '').trim(),
        cancelReason: map.cancelReason == null ? '' : String(row[map.cancelReason] || ''),
        station: map.station == null ? '' : normalizeStation_(row[map.station])
      };
      order.items.push(item);
      order.rowIndexes.push(i + 1);
      order.menu = order.items.map(itemEntry =>
        itemEntry.name + (itemEntry.quantity ? ' (x' + itemEntry.quantity + ')' : '')
      ).join('\n');
      if (!order.price && shown[map.price]) order.price = shown[map.price];
      if (!order.payment && map.payment != null) order.payment = shown[map.payment] || '';
      if (!order.slip && map.slip != null) order.slip = String(row[map.slip] || '');
      if (!order.printed && map.printed != null && row[map.printed]) order.printed = String(row[map.printed]);
      if (!order.subtotal && map.subtotal != null) order.subtotal = shown[map.subtotal] || '';
      if (!order.serviceCharge && map.serviceCharge != null) order.serviceCharge = shown[map.serviceCharge] || '';
      if (!order.vat && map.vat != null) order.vat = shown[map.vat] || '';
      if (!order.queueNo && map.queueNo != null && row[map.queueNo]) order.queueNo = String(row[map.queueNo]).trim();
      if (!order.scheduledFor && map.scheduledFor != null && row[map.scheduledFor]) order.scheduledFor = scheduledText_(row[map.scheduledFor]);
      if (!order.bookingMeta && map.bookingMeta != null && row[map.bookingMeta]) order.bookingMeta = parseBookingMeta_(row[map.bookingMeta]);
      if (!order.acceptedAt && map.acceptedAt != null && shown[map.acceptedAt]) order.acceptedAt = String(shown[map.acceptedAt]).trim();
    }
  });

  const orders = Object.keys(grouped).map(key => {
    const order = grouped[key];
    // แยก metadata ภายในออกจาก bookingMeta เพราะ KDS ใช้ bookingMeta เป็นข้อมูลจองโต๊ะ
    const meta = order.bookingMeta;
    order.paidBeforePause = !!(order.source === 'HOTEL' && meta && meta.paidBeforePause);
    order.paidAfterClose = !!(order.source === 'HOTEL' && meta && meta.paidAfterClose);
    order.hasUnavailableItems = !!(order.source === 'HOTEL' && meta && meta.hasUnavailableItems);
    order.unavailableItemIds = (order.source === 'HOTEL' && meta && Array.isArray(meta.unavailableItemIds)) ? meta.unavailableItemIds.slice() : [];
    order.editVersion = meta && Number(meta.editVersion) > 0 ? Number(meta.editVersion) : 0;
    order.editNote = meta && meta.editNote ? String(meta.editNote) : '';
    order.editedAt = meta && meta.editedAt ? String(meta.editedAt) : '';
    order.originalTotal = meta && meta.originalTotal != null && meta.originalTotal !== '' ? Number(meta.originalTotal) : null;
    order.priceDiff = meta && meta.priceDiff != null && meta.priceDiff !== '' ? Number(meta.priceDiff) : null;
    order.staffCreated = !!(meta && meta.staffCreated);
    order.staffNote = meta && meta.staffNote ? String(meta.staffNote) : '';
    if (meta && order.source === 'HOTEL') {
      ['paidBeforePause', 'paidAfterClose', 'hasUnavailableItems', 'unavailableItemIds',
        'editVersion', 'editNote', 'editedAt', 'originalTotal', 'priceDiff',
        'staffCreated', 'staffNote'].forEach(prop => { delete meta[prop]; });
      if (!Object.keys(meta).length) order.bookingMeta = null;
    }
    // ให้ทุกหน้า KDS (รวม mana-smart-crm) แสดงข้อมูลการจองครบทั้ง ชื่อ + เบอร์โทร + วันที่/เวลา + การสั่งล่วงหน้า
    if (order.source === 'RESERVATION') {
      order.name = formatReservationGuestName_(order.name, order.phone);
      if (meta) {
        const fixed = normalizeReservationMeta_(meta);
        if (fixed.slot !== String(meta.slot || '').trim() || fixed.iso !== meta.iso || fixed.dmy !== meta.dmy) {
          order.scheduledFor = reservationScheduledFor_(fixed.iso, fixed.slot);
          order.items.forEach(item => {
            if (String(item.name || '').indexOf('📅 ') !== 0) return;
            item.name = item.name.replace('วันที่ ' + meta.dmy, 'วันที่ ' + fixed.dmy).replace('เวลา ' + meta.slot, 'เวลา ' + fixed.slot);
          });
        }
        order.bookingMeta = fixed;
      }
      if (order.bookingMeta && order.items.length) {
        const firstName = String(order.items[0].name || '');
        if (firstName.indexOf('📅 ') !== 0) {
          const foodCount = order.bookingMeta.preorder ? order.items.length : 0;
          const summaryName = formatReservationSummaryItem_(order.bookingMeta, foodCount);
          if (/^จองโต๊ะล่วงหน้า\s*\(/.test(firstName)) {
            order.items[0].name = summaryName;
            order.items[0].station = 'BAR';
          } else {
            order.items.unshift({
              name: summaryName,
              quantity: 1,
              rowIndex: order.items[0].rowIndex,
              status: order.items[0].status,
              cancelReason: '',
              station: 'BAR'
            });
          }
        } else if (!order.items[0].station) {
          order.items[0].station = 'BAR';
        }
      }
    }
    const activeItems = order.items.filter(item => item.status.toLowerCase() !== 'cancelled');
    order.status = activeItems.length
      ? activeItems[0].status
      : 'Cancelled';
    order.menu = order.items.map(entry =>
      entry.name + (entry.quantity ? ' (x' + entry.quantity + ')' : '')
    ).join('\n');
    order.overdue = isOverduePending_(order.status, order.createdAt || order.timestamp, nowMs);
    order.canCancel = order.overdue;
    order.cancelReasonOptions = order.canCancel ? CANCEL_REASON_OPTIONS : [];
    return order;
  });
  return json({
    status: 'success',
    orders: orders,
    channels: listChannelsInfo_(),
    hotelIntake: hotelIntakeForKds_(),
    unavailableMenuIds: readUnavailableMenuIds_(false),
    afterHoursSlips: listPendingAfterHoursSlips_(),
    cancelReasonOptions: CANCEL_REASON_OPTIONS,
    supervisorCancelReasonOptions: SUPERVISOR_CANCEL_REASON_OPTIONS
  });
}

// ค้นหาออเดอร์ข้ามแผ่นงานทุกช่องทาง (Orders, Reservation Queue, Cookie Orders, ฯลฯ)
function findOrderSheetAndRows_(primarySheet, data) {
  const allSheets = getAllOrderSheets_(primarySheet);
  const reqSheetName = String((data && data.sheetName) || '').trim();
  const reqSource = String((data && data.source) || '').trim().toUpperCase();
  const ordered = allSheets.slice().sort((a, b) => {
    const aMatch = (reqSheetName && a.sheet.getName() === reqSheetName) || (reqSource && a.defaultSource === reqSource) ? 0 : 1;
    const bMatch = (reqSheetName && b.sheet.getName() === reqSheetName) || (reqSource && b.defaultSource === reqSource) ? 0 : 1;
    return aMatch - bMatch;
  });
  const orderId = String((data && data.orderId) || '').trim();
  if (orderId) {
    for (let s = 0; s < ordered.length; s++) {
      const entry = ordered[s];
      if (!entry.sheet || entry.sheet.getLastRow() < 2) continue;
      const range = entry.sheet.getDataRange();
      const rows = range.getValues();
      const display = range.getDisplayValues();
      const map = mapHeaders_(display[0] || []);
      const rowIndexes = orderRowIndexes_(rows, map, orderId);
      if (rowIndexes.length) {
        return { sheet: entry.sheet, rows: rows, display: display, map: map, orderId: orderId, rowIndexes: rowIndexes, defaultSource: entry.defaultSource };
      }
    }
    return { sheet: primarySheet, rows: [], display: [], map: {}, orderId: orderId, rowIndexes: [], defaultSource: 'HOTEL' };
  }
  const fallback = ordered[0] || { sheet: primarySheet, defaultSource: 'HOTEL' };
  if (!fallback.sheet || fallback.sheet.getLastRow() < 2) {
    return { sheet: fallback.sheet, rows: [], display: [], map: {}, orderId: '', rowIndexes: [], defaultSource: fallback.defaultSource };
  }
  const range = fallback.sheet.getDataRange();
  const rows = range.getValues();
  const display = range.getDisplayValues();
  const map = mapHeaders_(display[0] || []);
  const found = findOrderRows_(rows, map, data || {});
  return { sheet: fallback.sheet, rows: rows, display: display, map: map, orderId: found.orderId, rowIndexes: found.rowIndexes, defaultSource: fallback.defaultSource };
}

function getOrderStatus_(sheet, orderId) {
  const id = String(orderId || '').trim();
  if (!id) throw new Error('Order ID is required');
  const loc = findOrderSheetAndRows_(sheet, { orderId: id });
  if (!loc.rowIndexes.length) return json({ status: 'error', message: 'Order was not found' });
  const data = loc.rows, display = loc.display, map = loc.map, rowIndexes = loc.rowIndexes;

  const activeRowIndexes = rowIndexes.filter(r => String(data[r - 1][map.status] || '').trim().toLowerCase() !== 'cancelled');
  const primaryRowIdx = activeRowIndexes.length ? activeRowIndexes[0] : rowIndexes[0];
  const primaryRow = data[primaryRowIdx - 1];
  const primaryShown = display[primaryRowIdx - 1];
  const findFirst = (col, useDisplay) => {
    if (col == null) return '';
    const src = useDisplay ? display : data;
    for (let i = 0; i < activeRowIndexes.length; i++) {
      const val = src[activeRowIndexes[i] - 1][col];
      if (val !== '' && val != null) return val;
    }
    for (let i = 0; i < rowIndexes.length; i++) {
      const val = src[rowIndexes[i] - 1][col];
      if (val !== '' && val != null) return val;
    }
    return '';
  };
  const meta = map.bookingMeta == null ? null : parseBookingMeta_(findFirst(map.bookingMeta, false));
  const cancelReason = map.cancelReason == null ? '' : rowIndexes.map(r => String(data[r - 1][map.cancelReason] || '').trim()).find(Boolean) || '';
  const activeItems = activeRowIndexes.map(r => ({
    name: String(display[r - 1][map.menu] || ''),
    quantity: map.quantity == null || data[r - 1][map.quantity] === '' ? 1 : Number(data[r - 1][map.quantity]),
    station: map.station == null ? '' : normalizeStation_(data[r - 1][map.station])
  })).filter(it => it.name);
  return json({
    status: 'success',
    order: {
      orderId: id,
      sheetName: loc.sheet.getName(),
      status: activeRowIndexes.length ? String(primaryRow[map.status] || '').trim() : 'Cancelled',
      source: map.source == null || !primaryRow[map.source] ? loc.defaultSource : normalizeSource_(primaryRow[map.source]),
      queueNo: map.queueNo == null ? '' : String(findFirst(map.queueNo, false) || '').trim(),
      acceptedAt: map.acceptedAt == null ? '' : String(findFirst(map.acceptedAt, true) || '').trim(),
      scheduledFor: map.scheduledFor == null ? '' : scheduledText_(findFirst(map.scheduledFor, false)),
      assignedTable: meta && meta.assignedTable ? String(meta.assignedTable) : '',
      cancelReason: cancelReason,
      price: map.price == null ? '' : String(findFirst(map.price, true) || ''),
      subtotal: map.subtotal == null ? '' : String(findFirst(map.subtotal, true) || ''),
      serviceCharge: map.serviceCharge == null ? '' : String(findFirst(map.serviceCharge, true) || ''),
      vat: map.vat == null ? '' : String(findFirst(map.vat, true) || ''),
      editVersion: meta && Number(meta.editVersion) > 0 ? Number(meta.editVersion) : 0,
      editNote: meta && meta.editNote ? String(meta.editNote) : '',
      items: activeItems
    }
  });
}

function findOrderRows_(rows, map, data) {
  const orderId = String(data.orderId || '').trim();
  let rowIndexes = [];
  if (orderId && map.orderId != null) {
    rowIndexes = orderRowIndexes_(rows, map, orderId);
  } else {
    const rowIndex = Number(data.rowIndex);
    if (Number.isInteger(rowIndex) && rowIndex >= 2 && rowIndex <= rows.length) {
      const rowOrderId = map.orderId == null ? '' : String(rows[rowIndex - 1][map.orderId] || '').trim();
      rowIndexes = rowOrderId ? orderRowIndexes_(rows, map, rowOrderId) : [rowIndex];
    }
  }
  const resolvedOrderId = orderId || (rowIndexes.length && map.orderId != null ? String(rows[rowIndexes[0] - 1][map.orderId] || '').trim() : '');
  return { orderId: resolvedOrderId, rowIndexes: rowIndexes };
}

// พนักงานกดยืนยันรับออเดอร์ / การจองคิว → ออกเลขคิว (H-xxx / R-xxx / C-xxx) และลงคิว (Preparing หรือ Scheduled)
function acceptOrder_(sheet, data) {
  const found = findOrderSheetAndRows_(sheet, data);
  if (!found.rowIndexes.length) throw new Error('Order was not found');
  const targetSheet = found.sheet, rows = found.rows, map = found.map;

  const activeRowIndexes = found.rowIndexes.filter(rowIndex =>
    String(rows[rowIndex - 1][map.status] || '').trim().toLowerCase() !== 'cancelled'
  );
  if (!activeRowIndexes.length) throw new Error('Order has no active items');
  const activeStatuses = activeRowIndexes.map(r => String(rows[r - 1][map.status] || '').trim());
  if (activeStatuses.some(s => s !== 'Pending')) {
    throw new Error('Order status has changed; refresh the queue and try again');
  }

  const targetStatus = String(data.targetStatus || 'Preparing').trim() === 'Scheduled' ? 'Scheduled' : 'Preparing';
  const firstRow = rows[activeRowIndexes[0] - 1];
  const source = map.source == null || !firstRow[map.source] ? found.defaultSource : normalizeSource_(firstRow[map.source]);
  const existingQueue = map.queueNo == null ? '' : String(firstRow[map.queueNo] || '').trim();
  const queueNo = existingQueue || nextQueueNo_(rows, map, source, todayDateKey_());
  const acceptedAt = Utilities.formatDate(new Date(), DAILY_SALES_TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
  const assignedTable = String(data.assignedTable || '').trim();
  const kitchenNote = String(data.kitchenNote || '').trim();

  writeColumn_(targetSheet, map.status, activeRowIndexes.map(r => [r, targetStatus]));
  if (map.queueNo != null) writeColumn_(targetSheet, map.queueNo, activeRowIndexes.map(r => [r, queueNo]));
  if (map.acceptedAt != null) writeColumn_(targetSheet, map.acceptedAt, activeRowIndexes.map(r => [r, acceptedAt]));

  if ((assignedTable || kitchenNote) && map.bookingMeta != null) {
    const meta = parseBookingMeta_(firstRow[map.bookingMeta]) || {};
    if (assignedTable) meta.assignedTable = assignedTable;
    if (kitchenNote) meta.kitchenNote = kitchenNote;
    writeColumn_(targetSheet, map.bookingMeta, [[activeRowIndexes[0], JSON.stringify(meta)]]);
  }

  if (source === 'RESERVATION' && found.orderId) {
    notifyBookingSystem_(found.orderId, 'confirmed', {
      queueNo: queueNo,
      targetStatus: targetStatus,
      assignedTable: assignedTable
    });
  }

  return json({
    status: 'success',
    orderId: found.orderId,
    sheetName: targetSheet.getName(),
    source: source,
    queueNo: queueNo,
    orderStatus: targetStatus,
    acceptedAt: acceptedAt,
    assignedTable: assignedTable,
    rowIndexes: activeRowIndexes
  });
}

// ยกเลิกออเดอร์/การจองพร้อมระบุสาเหตุและรหัสหัวหน้างานรับทราบ
function rejectOrder_(sheet, data) {
  const found = findOrderSheetAndRows_(sheet, data);
  if (!found.rowIndexes.length) throw new Error('Order was not found');
  const targetSheet = found.sheet, rows = found.rows, map = found.map;

  const reason = String(data.reason || data.cancelReason || '').trim();
  if (reason.length < 2) throw new Error('Cancellation reason is required');
  if (data.supervisorAcknowledged === false) throw new Error('Supervisor acknowledgement is required');
  const supervisorName = String(data.supervisorName || '').trim();
  const fullReason = supervisorName
    ? (reason + ' (หัวหน้างานรับทราบ: ' + supervisorName + ')')
    : (reason + ' (หัวหน้างานอนุมัติ)');

  const activeRowIndexes = found.rowIndexes.filter(rowIndex =>
    String(rows[rowIndex - 1][map.status] || '').trim().toLowerCase() !== 'cancelled'
  );
  if (!activeRowIndexes.length) throw new Error('Order has no active items');
  const activeStatuses = activeRowIndexes.map(r => String(rows[r - 1][map.status] || '').trim().toLowerCase());
  if (activeStatuses.some(s => s === 'completed')) {
    throw new Error('Completed orders cannot be cancelled');
  }

  const firstRow = rows[activeRowIndexes[0] - 1];
  const source = map.source == null || !firstRow[map.source] ? found.defaultSource : normalizeSource_(firstRow[map.source]);

  writeColumn_(targetSheet, map.cancelReason, activeRowIndexes.map(r => [r, fullReason]));
  writeColumn_(targetSheet, map.status, activeRowIndexes.map(r => [r, 'Cancelled']));

  if (source === 'RESERVATION' && found.orderId) {
    notifyBookingSystem_(found.orderId, 'cancelled', { reason: fullReason });
  }

  return json({
    status: 'success',
    orderId: found.orderId,
    sheetName: targetSheet.getName(),
    source: source,
    orderStatus: 'Cancelled',
    reason: fullReason,
    rowIndexes: activeRowIndexes
  });
}

function updateStatus_(sheet, data) {
  const found = findOrderSheetAndRows_(sheet, data);
  const orderId = found.orderId;
  const rowIndexes = found.rowIndexes;
  if (!rowIndexes.length) throw new Error('Order was not found');
  const targetSheet = found.sheet, rows = found.rows, map = found.map;

  const status = String(data.status || '').trim();
  if (!status) throw new Error('Status is required');
  if (ORDER_WORKFLOW_STATUSES.indexOf(status) < 0) throw new Error('Choose a valid order status');
  // รายการที่ถูกยกเลิกไปแล้ว (เช่น ลูกค้าไม่เอาแล้ว) ต้องคงสถานะและเหตุผลเดิมไว้
  const activeRowIndexes = rowIndexes.filter(rowIndex =>
    String(rows[rowIndex - 1][map.status] || '').trim().toLowerCase() !== 'cancelled'
  );

  if (status.toLowerCase() === 'cancelled') {
    const reason = String(data.reason || data.cancelReason || '').trim();
    if (CANCEL_REASON_OPTIONS.indexOf(reason) < 0) throw new Error('Choose a valid cancellation reason');
    if (!activeRowIndexes.length) throw new Error('Order has no active items');
    const first = rows[activeRowIndexes[0] - 1];
    if (!isOverduePending_(first[map.status], first[map.timestamp], Date.now())) {
      throw new Error('Only Pending orders older than one hour can be cancelled');
    }
    writeColumn_(targetSheet, map.cancelReason, activeRowIndexes.map(rowIndex => [rowIndex, reason]));
    writeColumn_(targetSheet, map.status, activeRowIndexes.map(rowIndex => [rowIndex, status]));
    return json({ status: 'success', orderId: orderId, sheetName: targetSheet.getName(), rowIndexes: activeRowIndexes });
  }
  if (!activeRowIndexes.length) throw new Error('Order has no active items');

  const activeStatuses = activeRowIndexes.map(rowIndex =>
    String(rows[rowIndex - 1][map.status] || '').trim()
  );
  const source = map.source == null || !rows[activeRowIndexes[0] - 1][map.source] ? found.defaultSource : normalizeSource_(rows[activeRowIndexes[0] - 1][map.source]);
  const allowedPrevious = status === 'Scheduled' ? ['Pending']
    : status === 'Preparing' ? ['Pending', 'Scheduled']
      : status === 'Ready' ? ['Preparing']
        : status === 'Completed' ? (source !== 'HOTEL' ? ['Ready', 'Preparing', 'Scheduled'] : ['Ready', 'Preparing']) : [];
  if (!allowedPrevious.length) throw new Error('Choose a valid next order status');
  if (activeStatuses.some(current => allowedPrevious.indexOf(current) < 0)) {
    throw new Error('Order status has changed; refresh the queue and try again');
  }
  // คิวจองปิดเป็น "มาถึงแล้ว" ก่อนวันนัดไม่ได้ (กันจอที่ยังไม่รีเฟรชและการกดผิด)
  if (status === 'Completed' && source === 'RESERVATION') {
    const first = rows[activeRowIndexes[0] - 1];
    const visitDate = orderVisitDate_(first, map);
    if (validDateKey_(visitDate) && visitDate > todayDateKey_()) {
      throw new Error('คิวนี้นัดวันที่ ' + visitDate.split('-').reverse().join('/') + ' ยังไม่ถึงวันนัด จึงบันทึกว่ามาถึงแล้วไม่ได้ (ถ้าลูกค้าเลื่อนมาวันนี้ ให้หัวหน้างานแก้วันจองก่อน)');
    }
  }

  let queueNo = map.queueNo == null ? '' : String(rows[activeRowIndexes[0] - 1][map.queueNo] || '').trim();
  if ((status === 'Preparing' || status === 'Scheduled') && !queueNo) {
    queueNo = nextQueueNo_(rows, map, source, todayDateKey_());
    const acceptedAt = Utilities.formatDate(new Date(), DAILY_SALES_TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
    if (map.queueNo != null) writeColumn_(targetSheet, map.queueNo, activeRowIndexes.map(r => [r, queueNo]));
    if (map.acceptedAt != null) writeColumn_(targetSheet, map.acceptedAt, activeRowIndexes.map(r => [r, acceptedAt]));
  }

  writeColumn_(targetSheet, map.status, activeRowIndexes.map(rowIndex => [rowIndex, status]));
  return json({ status: 'success', orderId: orderId, sheetName: targetSheet.getName(), queueNo: queueNo, rowIndexes: activeRowIndexes });
}

function cancelItem_(sheet, data) {
  let targetSheet = sheet;
  if (data.orderId) {
    const found = findOrderSheetAndRows_(sheet, { orderId: data.orderId, sheetName: data.sheetName, source: data.source });
    if (found.rowIndexes.length && found.sheet) targetSheet = found.sheet;
  } else if (data.sheetName || data.source) {
    targetSheet = getSourceSheet_(data.source || 'HOTEL', false, sheet) || sheet;
  }
  const map = headerMap_(targetSheet);
  const rowIndex = Number(data.rowIndex);
  if (!Number.isInteger(rowIndex) || rowIndex < 2 || rowIndex > targetSheet.getLastRow()) {
    throw new Error('Menu item was not found');
  }
  const row = targetSheet.getRange(rowIndex, 1, 1, targetSheet.getLastColumn()).getValues()[0];
  const orderId = String(row[map.orderId] || '');
  if (data.orderId && String(data.orderId) !== orderId) {
    throw new Error('Menu item no longer belongs to this order');
  }
  if (String(row[map.status] || '').trim().toLowerCase() !== 'pending') {
    throw new Error('Only pending menu items can be cancelled');
  }
  targetSheet.getRange(rowIndex, map.status + 1).setValue('Cancelled');
  targetSheet.getRange(rowIndex, map.cancelReason + 1).setValue(KDS_ITEM_CANCEL_REASON);
  return json({ status: 'success', orderId: orderId, sheetName: targetSheet.getName(), rowIndex: rowIndex });
}

function markPrinted_(sheet, data) {
  const orderId = String(data.orderId || '').trim();
  const route = String(data.route || '').trim().toUpperCase();
  if (!orderId) throw new Error('Order ID is required');
  if (VALID_PRINT_ROUTES.indexOf(route) < 0) throw new Error('Print route must be KITCHEN, PIZZA, BAR or RECEIPT');
  const found = findOrderSheetAndRows_(sheet, { orderId: orderId, sheetName: data.sheetName, source: data.source });
  const targetSheet = found.sheet || sheet;
  const map = found.rowIndexes.length ? found.map : headerMap_(targetSheet);
  if (map.orderId == null) throw new Error('Order ID column was not found');
  if (map.printed == null) throw new Error('Printed column was not found');
  if (!found.rowIndexes.length) throw new Error('Order was not found');
  const rows = found.rows, rowIndexes = found.rowIndexes;

  const stamp = Utilities.formatDate(new Date(), DAILY_SALES_TIMEZONE, 'yyyy-MM-dd HH:mm:ss') + ' ' + route;
  const updates = [];
  rowIndexes.forEach(rowIndex => {
    const current = String(rows[rowIndex - 1][map.printed] || '');
    const routes = current.split(',').map(value => value.trim()).filter(Boolean);
    if (routes.indexOf(route) < 0) {
      routes.push(route);
      updates.push([rowIndex, routes.join(',')]);
    }
  });
  writeColumn_(targetSheet, map.printed, updates);
  return json({ status: 'success', orderId: orderId, sheetName: targetSheet.getName(), route: route, printedAt: stamp, rowIndexes: rowIndexes });
}

function requireKdsActionToken_(data) {
  const expected = PropertiesService.getScriptProperties().getProperty(KDS_ACTION_TOKEN_PROPERTY);
  if (!expected) throw new Error(KDS_ACTION_TOKEN_PROPERTY + ' is not configured in Script Properties');
  if (String(data.token || '') !== expected) throw new Error('KDS authorization failed');
}

function requireSupervisorCancelAuth_(data) {
  const props = PropertiesService.getScriptProperties();
  const expected = props.getProperty(SUPERVISOR_CANCEL_CODE_PROPERTY) || props.getProperty(KDS_ACTION_TOKEN_PROPERTY);
  if (!expected) throw new Error(SUPERVISOR_CANCEL_CODE_PROPERTY + ' is not configured in Script Properties');
  const provided = String(data.supervisorCode || data.code || '').trim();
  if (!provided || provided !== expected) throw new Error('Supervisor authorization failed');
}

// ปุ่มเปิด/ปิดรับโรงแรมใช้ได้เฉพาะ Supervisor/BOM: ต้องตั้งรหัสแยก ไม่ยอมให้รหัส KDS ของพนักงานใช้แทน
function requireHotelIntakeAuth_(data) {
  const props = PropertiesService.getScriptProperties();
  const code = props.getProperty(SUPERVISOR_CANCEL_CODE_PROPERTY);
  if (!code || code === props.getProperty(KDS_ACTION_TOKEN_PROPERTY)) throw new Error('Separate supervisor code is required for hotel intake');
  requireSupervisorCancelAuth_(data);
}

// พนักงานแก้ไขออเดอร์ (กรณีเมนูหมด/ไม่พร้อมจำหน่าย หรือลูกค้าเปลี่ยน/เพิ่มรายการ)
// ไม่ลบแถวเดิมเพื่อเก็บประวัติครบ: รายการที่ตัดออกจะถูกเปลี่ยนสถานะเป็น Cancelled พร้อมเหตุผล และคำนวณยอด ++ ใหม่
function editOrder_(sheet, data) {
  const found = findOrderSheetAndRows_(sheet, data);
  if (!found.rowIndexes.length) throw new Error('Order was not found');
  const targetSheet = found.sheet, rows = found.rows, display = found.display, map = found.map;

  const activeRowIndexes = found.rowIndexes.filter(r =>
    String(rows[r - 1][map.status] || '').trim().toLowerCase() !== 'cancelled'
  );
  if (!activeRowIndexes.length) throw new Error('Order has no active items');
  const currentStatuses = activeRowIndexes.map(r => String(rows[r - 1][map.status] || '').trim());
  const currentStatusLow = currentStatuses[0].toLowerCase();
  if (currentStatusLow === 'completed' || currentStatusLow === 'cancelled') {
    throw new Error('Completed or cancelled orders cannot be edited');
  }
  const orderStatus = currentStatuses[0] || 'Pending';

  const firstActiveRow = rows[activeRowIndexes[0] - 1];
  const orderTs = firstActiveRow[map.timestamp] instanceof Date && !isNaN(firstActiveRow[map.timestamp].getTime())
    ? firstActiveRow[map.timestamp]
    : (timestampMs_(firstActiveRow[map.timestamp]) != null ? new Date(timestampMs_(firstActiveRow[map.timestamp])) : new Date());
  const orderDate = dateKey_(orderTs, DAILY_SALES_TIMEZONE);
  if (orderDate && dailyClosingRecord_(orderDate)) {
    throw new Error('Sales for the order date are closed');
  }

  if (!Array.isArray(data.items) || !data.items.length) {
    throw new Error('Edited order needs at least one menu item');
  }
  const parsedItems = data.items.map(it => {
    const name = String((it && (it.name || it.menu)) || '').trim();
    const quantity = Number(it && (it.quantity == null ? it.qty : it.quantity));
    const price = moneyNumber_(it && it.price);
    if (!name || !Number.isInteger(quantity) || quantity < 1) {
      throw new Error('Each item needs a name and a positive whole-number quantity');
    }
    if (price == null || price < 0) {
      throw new Error('Each edited menu item needs a valid price');
    }
    const note = String((it && it.note) || '').trim();
    const fullName = note && !/\[[^\]]*\]\s*$/.test(name) ? (name + ' [' + note + ']') : name;
    const rowIdx = Number(it && it.rowIndex);
    return {
      rowIndex: Number.isInteger(rowIdx) && rowIdx >= 2 ? rowIdx : null,
      name: fullName,
      quantity: quantity,
      price: price,
      station: normalizeStation_(it && it.station)
    };
  });

  const bill = orderBill_({ items: parsedItems, price: null }, orderTs);
  if (!bill) throw new Error('Could not calculate edited order total');

  const findVal = (col, useDisp) => {
    if (col == null) return '';
    const src = useDisp ? display : rows;
    for (let i = 0; i < activeRowIndexes.length; i++) {
      const v = src[activeRowIndexes[i] - 1][col];
      if (v !== '' && v != null) return v;
    }
    for (let i = 0; i < found.rowIndexes.length; i++) {
      const v = src[found.rowIndexes[i] - 1][col];
      if (v !== '' && v != null) return v;
    }
    return '';
  };

  const source = map.source == null || !firstActiveRow[map.source] ? found.defaultSource : normalizeSource_(firstActiveRow[map.source]);
  const room = String(data.roomNumber != null ? data.roomNumber : (data.room != null ? data.room : findVal(map.room, true))).trim() || String(findVal(map.room, true)).trim();
  const name = String(data.name != null ? data.name : findVal(map.name, true)).trim();
  const phone = String(data.phone != null ? data.phone : findVal(map.phone, true)).trim();
  const payment = String(data.payment != null ? data.payment : findVal(map.payment, true)).trim();
  const slipUrl = String(findVal(map.slip, false) || '').trim();
  const queueNo = map.queueNo == null ? '' : String(findVal(map.queueNo, false) || '').trim();
  const acceptedAt = map.acceptedAt == null ? '' : String(findVal(map.acceptedAt, true) || '').trim();
  const scheduledFor = map.scheduledFor == null ? '' : scheduledText_(findVal(map.scheduledFor, false));
  const prevPriceNum = moneyNumber_(findVal(map.price, false));
  const existingMeta = parseBookingMeta_(findVal(map.bookingMeta, false)) || {};
  const originalTotal = existingMeta.originalTotal != null && existingMeta.originalTotal !== ''
    ? Number(existingMeta.originalTotal)
    : (prevPriceNum != null ? prevPriceNum : satangToBaht_(bill.total));
  const newTotal = satangToBaht_(bill.total);
  const priceDiff = satangToBaht_(toSatang_(newTotal) - toSatang_(originalTotal));
  const nextEditVersion = (Number(existingMeta.editVersion) || 0) + 1;
  const editNote = String(data.editNote || data.reason || KDS_ITEM_UNAVAILABLE_REASON).trim().slice(0, 200);
  const cancelReason = String(data.cancelReason || data.reason || KDS_ITEM_UNAVAILABLE_REASON).trim().slice(0, 200);
  const editedAt = Utilities.formatDate(new Date(), DAILY_SALES_TIMEZONE, 'yyyy-MM-dd HH:mm:ss');

  const updatedMeta = Object.assign({}, existingMeta, {
    editVersion: nextEditVersion,
    editedAt: editedAt,
    editNote: editNote,
    originalTotal: originalTotal,
    priceDiff: priceDiff
  });
  delete updatedMeta.hasUnavailableItems;
  delete updatedMeta.unavailableItemIds;

  const activeSet = Object.create(null);
  activeRowIndexes.forEach(r => { activeSet[r] = true; });
  const keptRowIndexes = Object.create(null);
  const keptUpdates = [];
  const itemsToAppend = [];

  parsedItems.forEach(it => {
    if (it.rowIndex && activeSet[it.rowIndex] && !keptRowIndexes[it.rowIndex]) {
      keptRowIndexes[it.rowIndex] = true;
      keptUpdates.push(it);
    } else {
      itemsToAppend.push(it);
    }
  });

  // แถวสรุปการจองโต๊ะ (📅 ...) ของคิวจองโต๊ะให้คงไว้เสมอ
  const preservedSummaryRows = [];
  if (source === 'RESERVATION') {
    activeRowIndexes.forEach(r => {
      if (keptRowIndexes[r]) return;
      const menuText = String(display[r - 1][map.menu] || '');
      if (menuText.indexOf('📅 ') === 0) {
        keptRowIndexes[r] = true;
        preservedSummaryRows.push(r);
      }
    });
  }

  const removedRowIndexes = activeRowIndexes.filter(r => !keptRowIndexes[r]);
  const wasPrinted = found.rowIndexes.some(r => map.printed != null && String(rows[r - 1][map.printed] || '').trim() !== '');
  const shouldReprint = (currentStatusLow === 'preparing' || wasPrinted) && data.reprint !== false;

  if (removedRowIndexes.length) {
    writeColumn_(targetSheet, map.status, removedRowIndexes.map(r => [r, 'Cancelled']));
    if (map.cancelReason != null) {
      writeColumn_(targetSheet, map.cancelReason, removedRowIndexes.map(r => [r, cancelReason]));
    }
  }

  if (keptUpdates.length) {
    writeColumn_(targetSheet, map.menu, keptUpdates.map(it => [it.rowIndex, it.name]));
    if (map.quantity != null) writeColumn_(targetSheet, map.quantity, keptUpdates.map(it => [it.rowIndex, it.quantity]));
    if (map.station != null) writeColumn_(targetSheet, map.station, keptUpdates.map(it => [it.rowIndex, it.station || '']));
    writeColumn_(targetSheet, map.room, keptUpdates.map(it => [it.rowIndex, room]));
    if (map.name != null) writeColumn_(targetSheet, map.name, keptUpdates.map(it => [it.rowIndex, name]));
    if (map.phone != null) {
      keptUpdates.forEach(it => {
        const pRange = targetSheet.getRange(it.rowIndex, map.phone + 1, 1, 1);
        if (typeof pRange.setNumberFormat === 'function') pRange.setNumberFormat('@');
      });
      writeColumn_(targetSheet, map.phone, keptUpdates.map(it => [it.rowIndex, phone]));
    }
    if (map.payment != null) writeColumn_(targetSheet, map.payment, keptUpdates.map(it => [it.rowIndex, payment]));
  }

  const appendedRowIndexes = [];
  if (itemsToAppend.length) {
    const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
    const width = targetSheet.getLastColumn();
    const newRows = itemsToAppend.map(it => {
      const row = new Array(width).fill('');
      row[map.timestamp] = orderTs;
      row[map.time] = Utilities.formatDate(orderTs, timezone, 'HH:mm');
      row[map.room] = room;
      row[map.name] = name;
      if (map.phone != null) row[map.phone] = phone;
      row[map.menu] = it.name;
      if (map.quantity != null) row[map.quantity] = it.quantity;
      row[map.price] = '';
      row[map.status] = orderStatus;
      if (map.payment != null) row[map.payment] = payment;
      if (map.orderId != null) row[map.orderId] = found.orderId;
      if (map.cancelReason != null) row[map.cancelReason] = '';
      if (map.station != null) row[map.station] = it.station || '';
      if (map.source != null) row[map.source] = source;
      if (map.queueNo != null) row[map.queueNo] = queueNo;
      if (map.scheduledFor != null) row[map.scheduledFor] = scheduledFor;
      if (map.acceptedAt != null) row[map.acceptedAt] = acceptedAt;
      return row;
    });
    const firstNewRow = targetSheet.getLastRow() + 1;
    const maxRows = targetSheet.getMaxRows();
    const extraRows = firstNewRow + newRows.length - 1 - maxRows;
    if (extraRows > 0) targetSheet.insertRowsAfter(maxRows, extraRows);
    if (map.phone != null) {
      const pRange = targetSheet.getRange(firstNewRow, map.phone + 1, newRows.length, 1);
      if (typeof pRange.setNumberFormat === 'function') pRange.setNumberFormat('@');
    }
    targetSheet.getRange(firstNewRow, 1, newRows.length, width).setValues(newRows);
    for (let i = 0; i < newRows.length; i++) appendedRowIndexes.push(firstNewRow + i);
  }

  const allActiveRows = Object.keys(keptRowIndexes).map(Number).concat(appendedRowIndexes).sort((a, b) => a - b);
  const allOrderRows = found.rowIndexes.concat(appendedRowIndexes).sort((a, b) => a - b);
  const primaryRowIndex = allActiveRows[0];

  // ย้ายราคา / สลิป / metadata ไปไว้ที่แถว active แรก และล้างแถวอื่นของออเดอร์เดียวกันเพื่อให้สรุปยอดขายตรงเสมอ
  writeColumn_(targetSheet, map.price, allOrderRows.map(r => [r, r === primaryRowIndex ? newTotal : '']));
  if (map.subtotal != null) writeColumn_(targetSheet, map.subtotal, allOrderRows.map(r => [r, r === primaryRowIndex ? satangToBaht_(bill.subtotal) : '']));
  if (map.serviceCharge != null) writeColumn_(targetSheet, map.serviceCharge, allOrderRows.map(r => [r, r === primaryRowIndex ? satangToBaht_(bill.serviceCharge) : '']));
  if (map.vat != null) writeColumn_(targetSheet, map.vat, allOrderRows.map(r => [r, r === primaryRowIndex ? satangToBaht_(bill.vat) : '']));
  if (map.slip != null) writeColumn_(targetSheet, map.slip, allOrderRows.map(r => [r, r === primaryRowIndex ? slipUrl : '']));
  if (map.bookingMeta != null) writeColumn_(targetSheet, map.bookingMeta, allOrderRows.map(r => [r, r === primaryRowIndex ? JSON.stringify(updatedMeta) : '']));
  if (shouldReprint && map.printed != null) {
    writeColumn_(targetSheet, map.printed, allOrderRows.map(r => [r, '']));
  }

  return json({
    status: 'success',
    orderId: found.orderId,
    sheetName: targetSheet.getName(),
    orderStatus: orderStatus,
    editVersion: nextEditVersion,
    reprinted: shouldReprint,
    removedCount: removedRowIndexes.length,
    activeRowIndexes: allActiveRows,
    bill: {
      subtotal: satangToBaht_(bill.subtotal),
      serviceCharge: satangToBaht_(bill.serviceCharge),
      vat: satangToBaht_(bill.vat),
      total: newTotal,
      originalTotal: originalTotal,
      priceDiff: priceDiff,
      serviceChargePercent: bill.serviceChargePercent
    }
  });
}

// พนักงานคีย์ออเดอร์ใหม่ / ออเดอร์ทดแทนจากหน้า KDS โดยตรง
function createStaffOrder_(sheet, data) {
  if (normalizeSource_(data.source || 'HOTEL') === 'HOTEL' && orderingHoursState_(Date.now()) !== 'open') {
    return json({status:'error', code:'hours_closed', message:'นอกเวลารับออเดอร์โรงแรม 11:00–21:00 น.'});
  }
  const room = String(data.roomNumber || data.room || '').trim();
  if (!room) throw new Error('Room is required');
  if (!Array.isArray(data.items) || !data.items.length) {
    throw new Error('Staff order needs at least one menu item');
  }
  const items = data.items.map(it => {
    const name = String((it && (it.name || it.menu)) || '').trim();
    const quantity = Number(it && (it.quantity == null ? it.qty : it.quantity));
    const price = moneyNumber_(it && it.price);
    if (!name || !Number.isInteger(quantity) || quantity < 1) {
      throw new Error('Each item needs a name and a positive whole-number quantity');
    }
    if (price == null || price < 0) {
      throw new Error('Each menu item needs a valid price');
    }
    return {
      name: name,
      quantity: quantity,
      price: price,
      note: String((it && it.note) || '').trim(),
      station: normalizeStation_(it && it.station)
    };
  });
  const now = new Date();
  const bill = orderBill_({ items: items, price: null }, now);
  if (!bill) throw new Error('Could not calculate order total');

  const source = normalizeSource_(data.source || 'HOTEL');
  const acceptImmediately = data.acceptImmediately === true;
  const targetSheet = source === 'HOTEL' ? sheet : (getSourceSheet_(source, true, sheet) || sheet);
  const existingRows = targetSheet.getLastRow() >= 1 ? targetSheet.getDataRange().getValues() : [HEADERS];
  const existingMap = mapHeaders_(existingRows[0] || HEADERS);
  const queueNo = acceptImmediately ? nextQueueNo_(existingRows, existingMap, source, todayDateKey_()) : '';
  const acceptedAt = acceptImmediately ? Utilities.formatDate(now, DAILY_SALES_TIMEZONE, 'yyyy-MM-dd HH:mm:ss') : '';
  const orderId = String(data.orderId || ('STF' + Utilities.formatDate(now, DAILY_SALES_TIMEZONE, 'yyMMdd-HHmm') + '-' + String(Math.floor(Math.random() * 900) + 100))).trim();
  const staffNote = String(data.staffNote || data.note || '').trim().slice(0, 200);
  const meta = { staffCreated: true };
  if (staffNote) meta.staffNote = staffNote;

  const response = appendOrder_(sheet, {
    orderId: orderId,
    roomNumber: room,
    name: String(data.name || '').trim(),
    phone: String(data.phone || '').trim(),
    items: items,
    price: satangToBaht_(bill.total),
    payment: String(data.payment || data.paymentMethod || 'คีย์โดยพนักงาน (KDS)').trim(),
    slipUrl: safeDriveSlipUrl_(data.slipUrl || ''),
    source: source
  }, {
    source: source,
    staffManual: true,
    status: acceptImmediately ? 'Preparing' : 'Pending',
    queueNo: queueNo,
    acceptedAt: acceptedAt,
    bookingMeta: meta
  });

  if (data.fromAfterHoursReportId) {
    try {
      resolveAfterHoursSlip_({
        reportId: data.fromAfterHoursReportId,
        resolvedBy: String(data.staffName || 'KDS').trim(),
        resolution: 'คีย์เป็นออร์เดอร์ ' + orderId
      });
    } catch (e) {
      console.error('Could not auto-resolve after-hours slip: ' + e.message);
    }
  }
  return response;
}

function requireBookingSyncToken_(data) {
  const props = PropertiesService.getScriptProperties();
  const expected = props.getProperty(BOOKING_SYNC_TOKEN_PROPERTY) || props.getProperty(KDS_ACTION_TOKEN_PROPERTY);
  if (!expected) throw new Error(BOOKING_SYNC_TOKEN_PROPERTY + ' is not configured in Script Properties');
  const provided = String(data.syncToken || data.token || '').trim();
  if (!provided || provided !== expected) throw new Error('Booking sync authorization failed');
}

function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.action === 'images') {
      return handleImages_();
    }
    if (e && e.parameter && e.parameter.action === 'getMenuAdmin') {
      return handleGetMenuAdmin_();
    }
    if (e && e.parameter && e.parameter.action === 'getMenuAvailability') {
      return json({ status: 'success', unavailableIds: readUnavailableMenuIds_(false) });
    }
    if (e && e.parameter && e.parameter.action === 'getChannels') {
      return json({ status: 'success', channels: listChannelsInfo_() });
    }
    if (e && e.parameter && e.parameter.action === 'getHotelIntake') {
      return json({ status: 'success', hotelIntake: hotelIntakeForGuest_() });
    }
    if (e && e.parameter && e.parameter.action === 'getOrders') {
      const sheet = getSheet();
      if (String(e.parameter.skipSync || '') !== '1') {
        maybeSyncReservationSheet_(sheet);
      }
      return getOrders_(sheet, { source: e.parameter.source || '' });
    }
    if (e && e.parameter && e.parameter.action === 'syncReservations') {
      const refreshPending = String(e.parameter.refresh || '') === '1';
      const result = withReservationSyncLock_(ORDER_LOCK_WAIT_MS, () => {
        const sheet = getSheet();
        const synced = syncReservationSheet_(sheet, { refreshPending: refreshPending });
        SpreadsheetApp.flush();
        return synced;
      });
      if (!result) return json({ status: 'error', code: 'busy', message: 'Order system is busy. Please try again.' });
      return json(result);
    }
    if (e && e.parameter && e.parameter.action === 'getOrderStatus') {
      return getOrderStatus_(getSheet(), e.parameter.orderId);
    }
    if (e && e.parameter && e.parameter.action === 'getDailySalesSummary') {
      const date = String(e.parameter.date || todayDateKey_());
      return json({ status: 'success', summary: dailySalesSummary_(getSheet(), date, e.parameter.source || '') });
    }
    if (e && e.parameter && e.parameter.action === 'getMonthlySalesSummary') {
      const year = parseInt(e.parameter.year, 10);
      const month = parseInt(e.parameter.month, 10);
      return json({ status: 'success', summary: monthlySalesSummary_(getSheet(), year, month, e.parameter.source || '') });
    }
    return json({ status: 'error', message: 'unknown action' });
  } catch (error) {
    console.error(error);
    return json({ status: 'error', message: error.message });
  }
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    if (data.action === 'uploadImage') return handleImageUpload_(data);
    if (data.action === 'addMenuItem') return handleAddMenuItem_(data);
    if (data.action === 'setMenuStatus') return handleSetMenuStatus_(data);
    const staffActions = [
      'updateStatus', 'acceptOrder', 'cancelItem', 'markPrinted',
      'closeDailySales', 'closeMonthlySales', 'syncReservations', 'setupChannelSheets',
      'editOrder', 'createStaffOrder', 'resolveAfterHoursSlip'
    ];
    if (staffActions.includes(data.action)) requireKdsActionToken_(data);
    else if (data.action === 'rejectOrder') requireSupervisorCancelAuth_(data);
    else if (data.action === 'setHotelIntake') requireHotelIntakeAuth_(data);
    else if (['createReservationOrder', 'createCookieOrder', 'createChannelOrder'].includes(data.action)) requireBookingSyncToken_(data);
    else if (data.action && data.action !== 'historicalOrder' && data.action !== 'reportAfterHoursSlip') {
      return json({ status: 'error', message: 'unknown action' });
    }

    // รอคิวสูงสุด 20 วินาที ถ้าไม่ว่างตอบ JSON code 'busy' ให้หน้าเว็บลูกค้าส่งซ้ำอัตโนมัติ (orderId เดิม ไม่เกิดออร์เดอร์ซ้ำ)
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(ORDER_LOCK_WAIT_MS)) {
      return json({ status: 'error', code: 'busy', message: 'Order system is busy. Please try again.' });
    }
    try {
      if (data.action === 'setHotelIntake') return setHotelIntake_(data);
      const sheet = getSheet();
      ensureOrderColumns_(sheet);
      if (data.action === 'setupChannelSheets') return json(setupChannelSheets());
      if (data.action === 'syncReservations') return json(syncReservationSheet_(sheet, { refreshPending: data.refresh === true }));
      if (data.action === 'acceptOrder') return acceptOrder_(sheet, data);
      if (data.action === 'rejectOrder') return rejectOrder_(sheet, data);
      if (data.action === 'editOrder') return editOrder_(sheet, data);
      if (data.action === 'createStaffOrder') return createStaffOrder_(sheet, data);
      if (data.action === 'reportAfterHoursSlip') return recordAfterHoursSlip_(data, 'ลูกค้าแจ้งโอนเงินตอนร้านปิดแล้ว');
      if (data.action === 'resolveAfterHoursSlip') return resolveAfterHoursSlip_(data);
      if (data.action === 'createReservationOrder') return createReservationOrder_(sheet, data);
      if (data.action === 'createCookieOrder') return createChannelOrder_(sheet, data, { source: 'COOKIE' });
      if (data.action === 'createChannelOrder') return createChannelOrder_(sheet, data);
      if (data.action === 'updateStatus') return updateStatus_(sheet, data);
      if (data.action === 'cancelItem') return cancelItem_(sheet, data);
      if (data.action === 'markPrinted') return markPrinted_(sheet, data);
      if (data.action === 'closeDailySales') return closeDailySales_(sheet, data);
      if (data.action === 'closeMonthlySales') return closeMonthlySales_(sheet, data);
      if (data.action === 'historicalOrder') return appendHistoricalOrder_(sheet, data);
      return appendOrder_(sheet, data, { source: 'HOTEL' });
    } finally {
      try {
        SpreadsheetApp.flush();
      } finally {
        lock.releaseLock();
      }
    }
  } catch (error) {
    return json({ status: 'error', message: error.message });
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function withReservationSyncLock_(waitMs, fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(waitMs)) return null;
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}
