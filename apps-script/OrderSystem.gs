// Shared In-Room Dining order endpoint for the ordering app and restaurant KDS.
// Deploy as a new version of the existing Apps Script web app.

const SHEET_GID = 1306309405;
const HEADERS = [
  'Timestamp', 'เวลา', 'Room', 'ชื่อ', 'Phone', 'Menu Details', 'จำนวน',
  'Price', 'Status', 'Payment', 'Order ID', 'Cancel Reason', 'Slip', 'Printed', 'Station',
  'Subtotal', 'Service Charge', 'VAT'
];
const VALID_STATIONS = ['KITCHEN', 'PIZZA', 'BAR'];
const VALID_PRINT_ROUTES = ['KITCHEN', 'PIZZA', 'BAR', 'RECEIPT'];
// สลิปโอนเงินเก็บใน Google Drive ของเจ้าของสคริปต์ (ไฟล์ส่วนตัว ไม่แชร์สาธารณะ)
const SLIP_FOLDER_NAME = 'MANA In-Room Slips';
const SLIP_MAX_BYTES = 5 * 1024 * 1024;
const SLIP_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const CANCEL_REASON_OPTIONS = ['เกินกำหนดเวลาชำระเงิน'];
const PAYMENT_TIMEOUT_MS = 60 * 60 * 1000;
const DAILY_SALES_TIMEZONE = 'Asia/Bangkok';
const DAILY_CLOSING_SHEET_NAME = 'Daily Sales Closing';
const DAILY_CLOSING_HEADERS = [
  'Date', 'Closed At', 'Completed Orders', 'Sales Total',
  'Payment Totals JSON', 'Pending Orders', 'Cancelled Orders', 'Orders Missing Price',
  'Subtotal Total', 'Service Charge Total', 'VAT Total'
];
const KDS_ITEM_CANCEL_REASON = 'ลูกค้าไม่เอาแล้ว';
const KDS_ACTION_TOKEN_PROPERTY = 'KDS_ACTION_TOKEN';
const ORDER_LOCK_WAIT_MS = 20000;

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

function dailySalesSummary_(sheet, date) {
  if (!validDateKey_(date)) throw new Error('Date must be YYYY-MM-DD');
  const map = headerMap_(sheet);
  const data = sheet.getDataRange().getValues();
  const timezone = DAILY_SALES_TIMEZONE;
  const grouped = Object.create(null);

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (!String(row[map.menu] || '').trim() || dateKey_(row[map.timestamp], timezone) !== date) continue;
    const orderId = map.orderId == null ? '' : String(row[map.orderId] || '');
    const key = orderId || 'legacy-row-' + (i + 1);
    let order = grouped[key];
    if (!order) {
      order = grouped[key] = { statuses: [], price: null, payment: '', subtotal: null, serviceCharge: null, vat: null };
    }
    order.statuses.push(String(row[map.status] || '').trim().toLowerCase());
    if (order.price == null && map.price != null && row[map.price] !== '') {
      order.price = toSatang_(row[map.price]);
    }
    ['subtotal', 'serviceCharge', 'vat'].forEach(field => {
      if (order[field] == null && map[field] != null && row[map[field]] !== '') order[field] = toSatang_(row[map[field]]);
    });
    if (!order.payment && map.payment != null) order.payment = String(row[map.payment] || '').trim();
  }

  const summary = {
    date: date,
    completedOrderCount: 0,
    pendingOrderCount: 0,
    cancelledOrderCount: 0,
    ordersWithoutAmount: 0,
    totalSales: 0,
    subtotalTotal: 0,
    serviceChargeTotal: 0,
    vatTotal: 0,
    paymentTotals: {},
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
  });
  ['totalSales', 'subtotalTotal', 'serviceChargeTotal', 'vatTotal'].forEach(field => {
    summary[field] = satangToBaht_(summary[field]);
  });
  Object.keys(summary.paymentTotals).forEach(payment => {
    summary.paymentTotals[payment] = satangToBaht_(summary.paymentTotals[payment]);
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
    vat: 'vat', 'ภาษีมูลค่าเพิ่ม': 'vat'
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
      return { id: String(item.id == null ? '' : item.id), name: name + (note ? ' [' + note + ']' : ''), baseName: name, quantity: quantity, station: station };
    });
  }
  const menu = String(data.menu || '').trim();
  if (!menu) throw new Error('Order menu is required');
  return [{ name: menu, quantity: '', station: normalizeStation_(data.station) }];
}

// ===== กฎเวลารับออเดอร์ฝั่งเซิร์ฟเวอร์ (ระบบทดลองเท่านั้น) =====
// ปิดไว้เป็นค่าเริ่มต้น: ระบบจริงไม่เปลี่ยนพฤติกรรมจนกว่าจะตั้ง Script Property ORDER_HOURS_ENFORCE = 'true'
// เวลาอ้างอิงคือนาฬิกาเซิร์ฟเวอร์ (Asia/Bangkok) ไม่ใช่นาฬิกาเครื่องลูกค้า
// ประเภท station ของเมนูอ่านจากตารางที่เชื่อถือได้ (Script Property TRUSTED_MENU_STATIONS = JSON {"byId":{id:STATION},"byName":{ชื่อ:STATION}})
// ไม่เชื่อ station ที่ลูกค้าส่งมา
const ORDER_HOURS_ENFORCE_PROPERTY = 'ORDER_HOURS_ENFORCE';
const TRUSTED_MENU_STATIONS_PROPERTY = 'TRUSTED_MENU_STATIONS';
const ORDER_HOURS_RULES = { open: '11:00', close: '21:30', timeZone: 'Asia/Bangkok', stationCutoffs: { PIZZA: '21:00' } };

function orderHoursEnforced_() {
  return String(PropertiesService.getScriptProperties().getProperty(ORDER_HOURS_ENFORCE_PROPERTY) || '').toLowerCase() === 'true';
}

function trustedMenuStations_() {
  const raw = PropertiesService.getScriptProperties().getProperty(TRUSTED_MENU_STATIONS_PROPERTY);
  if (!raw) return { byId: {}, byName: {} };
  const parsed = JSON.parse(raw);
  return { byId: parsed.byId || {}, byName: parsed.byName || {} };
}

function clockMinutes_(text) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(text || ''));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function bangkokMinutesOf_(date) {
  const hhmm = Utilities.formatDate(date, ORDER_HOURS_RULES.timeZone, 'HH:mm');
  return clockMinutes_(hhmm);
}

function orderHoursRejection_(items, now) {
  if (!orderHoursEnforced_()) return null;
  const minutes = bangkokMinutesOf_(now);
  const clock = Utilities.formatDate(now, ORDER_HOURS_RULES.timeZone, 'HH:mm');
  const rules = ORDER_HOURS_RULES;
  if (minutes < clockMinutes_(rules.open) || minutes >= clockMinutes_(rules.close)) {
    return {
      status: 'error', code: 'closed_shop', serverTime: clock,
      message: 'Ordering is closed (' + rules.open + '-' + rules.close + ' Bangkok time)'
    };
  }
  const trusted = trustedMenuStations_();
  const closed = [];
  const unknown = [];
  items.forEach(item => {
    const station = trusted.byId[item.id] || trusted.byName[item.baseName];
    if (!station) { unknown.push({ id: item.id, name: item.baseName }); return; }
    const cutoff = clockMinutes_(rules.stationCutoffs[station] || rules.close);
    if (minutes >= cutoff) closed.push({ id: item.id, name: item.baseName, station: station, cutoff: rules.stationCutoffs[station] || rules.close });
  });
  if (unknown.length) {
    return { status: 'error', code: 'unknown_item', serverTime: clock, unknownItems: unknown, message: 'Some items are not on the menu' };
  }
  if (closed.length) {
    return {
      status: 'error', code: 'closed_items', serverTime: clock, closedItems: closed,
      message: 'Some items are closed: ' + closed.map(c => c.name).join(', ')
    };
  }
  return null;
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

function appendOrder_(sheet, data, options) {
  const config = options || {};
  if (!config.historical && dailyClosingRecord_(todayDateKey_())) {
    throw new Error('Sales for today are closed; new orders are not being accepted');
  }
  const items = orderItems_(data);
  const map = headerMap_(sheet);
  const orderId = String(data.orderId || Utilities.getUuid());
  if (map.orderId != null && columnValues_(sheet, map.orderId).some(value => String(value || '') === orderId)) {
    return json({ status: 'success', orderId: orderId, duplicate: true });
  }

  // กฎเวลารับออเดอร์ฝั่งเซิร์ฟเวอร์ (เปิดเฉพาะระบบทดลอง: Script Property ORDER_HOURS_ENFORCE = 'true')
  // ปฏิเสธก่อนเขียนชีต → ไม่มีแถวใหม่และไม่เข้าคิวครัว
  if (!config.historical) {
    const hoursRejection = orderHoursRejection_(items, new Date());
    if (hoursRejection) return json(hoursRejection);
  }

  const now = config.timestamp || new Date();
  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const room = String(data.roomNumber || data.room || '').trim();
  const name = String(data.name || '').trim();
  const phone = String(data.phone || '').trim();
  if (!room) throw new Error('Room is required');
  const bill = orderBill_(data, now);
  if (bill && bill.mode !== 'plus') console.warn('Order ' + orderId + ' pricing mode: ' + bill.mode + ' (price ' + data.price + ')');
  const slipUrl = saveSlip_(data.slip, orderId);
  const slipState = !slipUrl ? 'none' : (slipUrl === SLIP_SAVE_FAILED ? 'failed' : 'saved');

  const width = sheet.getLastColumn();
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
    return row;
  });
  const firstRow = sheet.getLastRow() + 1;
  const maxRows = sheet.getMaxRows();
  const extraRows = firstRow + rows.length - 1 - maxRows;
  if (extraRows > 0) sheet.insertRowsAfter(maxRows, extraRows);
  sheet.getRange(firstRow, 1, rows.length, width).setValues(rows);
  return json({
    status: 'success', orderId: orderId, slip: slipState,
    bill: bill ? {
      subtotal: satangToBaht_(bill.subtotal), serviceCharge: satangToBaht_(bill.serviceCharge),
      vat: satangToBaht_(bill.vat), total: satangToBaht_(bill.total),
      serviceChargePercent: bill.serviceChargePercent, mode: bill.mode
    } : null
  });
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

function getOrders_(sheet) {
  const range = sheet.getDataRange();
  const data = range.getValues();
  const display = range.getDisplayValues();
  const map = mapHeaders_(display[0] || []);
  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const nowMs = Date.now();
  const grouped = {};

  for (let i = 1; i < data.length; i++) {
    const row = data[i], shown = display[i];
    if (!String(shown[map.menu] || '').trim()) continue;
    const orderId = map.orderId == null ? '' : String(row[map.orderId] || '');
    const key = orderId || 'legacy-row-' + (i + 1);
    let order = grouped[key];
    if (!order) {
      const timestamp = row[map.timestamp];
      order = grouped[key] = {
        orderId: orderId,
        timestamp: shown[map.timestamp] || '',
        createdAt: timestampMs_(timestamp) == null ? '' : new Date(timestampMs_(timestamp)).toISOString(),
        time: map.time == null ? formatTime_(timestamp, timezone) : shown[map.time],
        room: shown[map.room] || '',
        name: map.name == null ? '' : shown[map.name],
        price: shown[map.price] || '',
        status: shown[map.status] || '',
        payment: map.payment == null ? '' : shown[map.payment],
        cancelReason: map.cancelReason == null ? '' : shown[map.cancelReason],
        slip: map.slip == null ? '' : String(row[map.slip] || ''),
        printed: map.printed == null ? '' : String(row[map.printed] || ''),
        subtotal: map.subtotal == null ? '' : shown[map.subtotal],
        serviceCharge: map.serviceCharge == null ? '' : shown[map.serviceCharge],
        vat: map.vat == null ? '' : shown[map.vat],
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
    order.menu = order.items.map(entry =>
      entry.name + (entry.quantity ? ' (x' + entry.quantity + ')' : '')
    ).join('\n');
    if (!order.price && shown[map.price]) order.price = shown[map.price];
    if (!order.payment && map.payment != null) order.payment = shown[map.payment] || '';
    if (!order.slip && map.slip != null) order.slip = String(row[map.slip] || '');
    if (!order.subtotal && map.subtotal != null) order.subtotal = shown[map.subtotal] || '';
    if (!order.serviceCharge && map.serviceCharge != null) order.serviceCharge = shown[map.serviceCharge] || '';
    if (!order.vat && map.vat != null) order.vat = shown[map.vat] || '';
  }

  const orders = Object.keys(grouped).map(key => {
    const order = grouped[key];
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
    cancelReasonOptions: CANCEL_REASON_OPTIONS
  });
}

function updateStatus_(sheet, data) {
  const rows = sheet.getDataRange().getValues();
  const map = mapHeaders_(rows[0] || []);
  const orderId = String(data.orderId || '');
  let rowIndexes = [];
  if (orderId && map.orderId != null) {
    rowIndexes = orderRowIndexes_(rows, map, orderId);
  } else {
    const rowIndex = Number(data.rowIndex);
    if (Number.isInteger(rowIndex) && rowIndex >= 2 && rowIndex <= rows.length) {
      const rowOrderId = map.orderId == null ? '' : String(rows[rowIndex - 1][map.orderId] || '');
      rowIndexes = rowOrderId ? orderRowIndexes_(rows, map, rowOrderId) : [rowIndex];
    }
  }
  if (!rowIndexes.length) throw new Error('Order was not found');

  const status = String(data.status || '').trim();
  if (!status) throw new Error('Status is required');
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
    writeColumn_(sheet, map.cancelReason, activeRowIndexes.map(rowIndex => [rowIndex, reason]));
  }

  writeColumn_(sheet, map.status, activeRowIndexes.map(rowIndex => [rowIndex, status]));
  return json({ status: 'success', orderId: orderId, rowIndexes: activeRowIndexes });
}

function cancelItem_(sheet, data) {
  const map = headerMap_(sheet);
  const rowIndex = Number(data.rowIndex);
  if (!Number.isInteger(rowIndex) || rowIndex < 2 || rowIndex > sheet.getLastRow()) {
    throw new Error('Menu item was not found');
  }
  const row = sheet.getRange(rowIndex, 1, 1, sheet.getLastColumn()).getValues()[0];
  const orderId = String(row[map.orderId] || '');
  if (data.orderId && String(data.orderId) !== orderId) {
    throw new Error('Menu item no longer belongs to this order');
  }
  if (String(row[map.status] || '').trim().toLowerCase() !== 'pending') {
    throw new Error('Only pending menu items can be cancelled');
  }
  sheet.getRange(rowIndex, map.status + 1).setValue('Cancelled');
  sheet.getRange(rowIndex, map.cancelReason + 1).setValue(KDS_ITEM_CANCEL_REASON);
  return json({ status: 'success', orderId: orderId, rowIndex: rowIndex });
}

function markPrinted_(sheet, data) {
  const map = headerMap_(sheet);
  const orderId = String(data.orderId || '').trim();
  const route = String(data.route || '').trim().toUpperCase();
  if (!orderId) throw new Error('Order ID is required');
  if (VALID_PRINT_ROUTES.indexOf(route) < 0) throw new Error('Print route must be KITCHEN, PIZZA, BAR or RECEIPT');
  if (map.orderId == null) throw new Error('Order ID column was not found');
  if (map.printed == null) throw new Error('Printed column was not found');

  const rows = sheet.getDataRange().getValues();
  const rowIndexes = orderRowIndexes_(rows, map, orderId);
  if (!rowIndexes.length) throw new Error('Order was not found');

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
  writeColumn_(sheet, map.printed, updates);
  return json({ status: 'success', orderId: orderId, route: route, printedAt: stamp, rowIndexes: rowIndexes });
}

function requireKdsActionToken_(data) {
  const expected = PropertiesService.getScriptProperties().getProperty(KDS_ACTION_TOKEN_PROPERTY);
  if (!expected) throw new Error(KDS_ACTION_TOKEN_PROPERTY + ' is not configured in Script Properties');
  if (String(data.token || '') !== expected) throw new Error('KDS authorization failed');
}

function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.action === 'images') {
      return handleImages_();
    }
    if (e && e.parameter && e.parameter.action === 'whoami') {
      // read-only: which environment is this? (production has no APP_ENVIRONMENT property, so it answers 'production')
      const props = PropertiesService.getScriptProperties();
      return json({ status: 'success', environment: String(props.getProperty('APP_ENVIRONMENT') || 'production'), id: String(props.getProperty('APP_ENV_ID') || '') });
    }
    if (e && e.parameter && e.parameter.action === 'hoursStatus') {
      // read-only: server clock so the page can show the real opening status (never the guest's device clock)
      const now = new Date();
      return json({
        status: 'success', serverMs: now.getTime(), serverTime: Utilities.formatDate(now, ORDER_HOURS_RULES.timeZone, 'HH:mm'),
        timeZone: ORDER_HOURS_RULES.timeZone, enforced: orderHoursEnforced_(), rules: ORDER_HOURS_RULES
      });
    }
    if (e && e.parameter && e.parameter.action === 'getOrders') {
      return getOrders_(getSheet());
    }
    if (e && e.parameter && e.parameter.action === 'getDailySalesSummary') {
      const date = String(e.parameter.date || todayDateKey_());
      return json({ status: 'success', summary: dailySalesSummary_(getSheet(), date) });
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
    const staffActions = ['cancelItem', 'markPrinted', 'closeDailySales'];
    if (staffActions.includes(data.action)) requireKdsActionToken_(data);
    else if (data.action && data.action !== 'updateStatus' && data.action !== 'historicalOrder') {
      return json({ status: 'error', message: 'unknown action' });
    }

    // รอคิวสูงสุด 20 วินาที ถ้าไม่ว่างตอบ JSON code 'busy' ให้หน้าเว็บลูกค้าส่งซ้ำอัตโนมัติ (orderId เดิม ไม่เกิดออร์เดอร์ซ้ำ)
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(ORDER_LOCK_WAIT_MS)) {
      return json({ status: 'error', code: 'busy', message: 'Order system is busy. Please try again.' });
    }
    try {
      const sheet = getSheet();
      ensureOrderColumns_(sheet);
      if (data.action === 'updateStatus') return updateStatus_(sheet, data);
      if (data.action === 'cancelItem') return cancelItem_(sheet, data);
      if (data.action === 'markPrinted') return markPrinted_(sheet, data);
      if (data.action === 'closeDailySales') return closeDailySales_(sheet, data);
      if (data.action === 'historicalOrder') return appendHistoricalOrder_(sheet, data);
      return appendOrder_(sheet, data);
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
