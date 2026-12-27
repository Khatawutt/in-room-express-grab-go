/**
 * MANA In-Room Dining — cloud menu photos
 * วางไฟล์นี้ในโปรเจกต์ Apps Script เดิม (ตัวที่รับออร์เดอร์) แล้ว Deploy เวอร์ชันใหม่ (Manage deployments → Edit → New version)
 *
 * ตั้งค่าครั้งเดียว: Project Settings → Script properties
 *   DEV_USER = tigg3r
 *   DEV_PASS = (รหัสผ่าน)
 *
 * แก้ doPost / doGet เดิมให้เรียกตัวจัดการนี้ก่อน:
 *
 *   function doPost(e) {
 *     const body = JSON.parse(e.postData.contents);
 *     if (body.action === 'uploadImage') return handleImageUpload_(body);
 *     if (body.action === 'addMenuItem') return handleAddMenuItem_(body);
 *     ... โค้ดรับออร์เดอร์เดิม ...
 *   }
 *
 *   function doGet(e) {
 *     if (e.parameter.action === 'images') return handleImages_();
 *     ... (ถ้ามีโค้ดเดิม) ...
 *   }
 */

const IMG_FOLDER_NAME = 'MANA Menu Images';
const MENU_SHEET_NAME = 'Menu Master';
// Menu Master อยู่คนละสเปรดชีตกับ Express_Dining_Orders (ชีตออเดอร์) — ต้องตรงกับ CONFIG.sheetCsvUrl
const SPREADSHEET_ID = '1MWkR54_sV-OefojejA03-qxS4Eo0apkkGXu2jNaboHk';
// แท็บที่เว็บอ่าน (Menu_POS_Export) — ทั้งแท็บเป็นผลของ ARRAYFORMULA ห้ามเขียนทับ
const MENU_SHEET_GID = 20241106;
// แท็บต้นฉบับที่คนแก้เมนูจริง — เขียนรูปและเมนูใหม่ที่นี่เท่านั้น
const MENU_SOURCE_SHEET_NAME = 'MANA Ratchayothin Database - Menu_Master';
const MENU_STATUSES = ['พร้อมขาย', 'งดขายชั่วคราว'];

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function menuBook_() {
  return SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActive();
}
function menuSheet_() {
  const ss = menuBook_();
  return ss.getSheets().filter(s => s.getSheetId() === MENU_SHEET_GID)[0] || ss.getSheetByName(MENU_SHEET_NAME);
}
function menuSourceSheet_() {
  return menuBook_().getSheetByName(MENU_SOURCE_SHEET_NAME);
}
function imgFolder_() {
  const it = DriveApp.getFoldersByName(IMG_FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(IMG_FOLDER_NAME);
}
function cols_(head) {
  const h = head.map(x => String(x).trim().toLowerCase());
  const at = name => h.indexOf(name);
  return {
    id: at('id'), status: at('status'), cat: at('category'), sub: at('subcategory'),
    th: at('name th'), en: at('name en'), zh: at('name chi'),
    price: at('price (thb)'), delivery: at('delivery price (thb)'),
    preview: at('image preview'), img: at('image url'), notes: at('notes')
  };
}
/** หาแถวหัวตาราง (แถวที่มีคอลัมน์ ID) ในแท็บต้นฉบับ → {sheet, values, head (index 0-based), c} */
function menuSourceTable_() {
  const sh = menuSourceSheet_();
  if (!sh) return null;
  const values = sh.getDataRange().getValues();
  for (let r = 0; r < Math.min(values.length, 20); r++) {
    const c = cols_(values[r]);
    if (c.id >= 0 && c.img >= 0) return { sheet: sh, values: values, head: r, c: c };
  }
  return null;
}
function devAuthorized_(b) {
  const p = PropertiesService.getScriptProperties();
  const user = p.getProperty('DEV_USER'), pass = p.getProperty('DEV_PASS');
  return !!(user && pass && b.user === user && b.pass === pass);
}

/** POST {action:'uploadImage', id, data(base64), mime, user, pass} → {status, url} */
function handleImageUpload_(b) {
  if (!devAuthorized_(b)) return json_({ status: 'error', message: 'unauthorized' });
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(b.id || '')) return json_({ status: 'error', message: 'bad id' });
  const mime = /^image\/(webp|jpeg|png)$/.test(b.mime) ? b.mime : 'image/jpeg';
  const ext = mime === 'image/webp' ? '.webp' : mime === 'image/png' ? '.png' : '.jpg';

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const t = menuSourceTable_();
    if (!t) return json_({ status: 'error', message: 'Menu Master needs ID and Image URL columns' });
    let row = -1;
    for (let r = t.head + 1; r < t.values.length; r++) {
      if (String(t.values[r][t.c.id]).trim() === b.id) { row = r; break; }
    }
    if (row < 0) return json_({ status: 'error', message: 'menu id not found' });

    const folder = imgFolder_();
    const old = folder.searchFiles("title contains '" + b.id + "-'");
    while (old.hasNext()) old.next().setTrashed(true);

    const blob = Utilities.newBlob(Utilities.base64Decode(b.data), mime, b.id + '-' + Date.now() + ext);
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    const url = 'https://lh3.googleusercontent.com/d/' + file.getId() + '=w1080';

    t.sheet.getRange(row + 1, t.c.img + 1).setValue(url);
    return json_({ status: 'success', url: url });
  } finally {
    lock.releaseLock();
  }
}

/** GET ?action=images → {status, images:{ID:url}} — อ่านสดจากแท็บต้นฉบับ (ไม่ต้องรอ Publish to web) */
function handleImages_() {
  const t = menuSourceTable_();
  if (!t) return json_({ status: 'error', message: 'Menu Master needs ID and Image URL columns' });
  const images = {};
  for (let r = t.head + 1; r < t.values.length; r++) {
    const id = String(t.values[r][t.c.id]).trim(), url = String(t.values[r][t.c.img] || '').trim();
    if (id && url) images[id] = url;
  }
  return json_({ status: 'success', images: images });
}

function menuText_(value, max) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
}
function menuPrice_(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100000 ? Math.round(n * 100) / 100 : NaN;
}

/**
 * ขยายช่วงใน ARRAYFORMULA ของแท็บ Menu_POS_Export ให้ครอบแถวใหม่ (ขยายอย่างเดียว ไม่หด)
 * เช่น ...Menu_Master'!A6:L237 → A6:L238
 */
function extendMenuExport_(lastRow) {
  const ex = menuSheet_();
  if (!ex || ex.getName() === MENU_SOURCE_SHEET_NAME) return false;
  const cell = ex.getRange(2, 1);
  const formula = cell.getFormula();
  if (!formula) return false;
  let changed = false;
  const next = formula.replace(/(!\$?[A-Z]+\$?)(\d+)(:\$?[A-Z]+\$?)(\d+)/g, (all, a, start, b, end) => {
    if (Number(end) >= lastRow) return all;
    changed = true;
    return a + start + b + lastRow;
  });
  if (changed) {
    const m = /!\$?[A-Z]+\$?(\d+):/.exec(next);
    const need = 1 + (lastRow - (m ? Number(m[1]) : 6) + 1);
    if (ex.getMaxRows() < need) ex.insertRowsAfter(ex.getMaxRows(), need - ex.getMaxRows());
    cell.setFormula(next);
  }
  return changed;
}

/**
 * POST {action:'addMenuItem', user, pass, nameTh, nameEn, nameZh, category, subcategory, price, deliveryPrice, status}
 * → {status:'success', item:{id, ...}} เพิ่มแถวใหม่ท้ายแท็บต้นฉบับ แล้วขยายแท็บที่เว็บอ่าน
 */
function handleAddMenuItem_(b) {
  if (!devAuthorized_(b)) return json_({ status: 'error', message: 'unauthorized' });
  const item = {
    nameTh: menuText_(b.nameTh, 120), nameEn: menuText_(b.nameEn, 120), nameZh: menuText_(b.nameZh, 120),
    category: menuText_(b.category, 60), subcategory: menuText_(b.subcategory, 60),
    price: menuPrice_(b.price), deliveryPrice: menuPrice_(b.deliveryPrice),
    status: MENU_STATUSES.indexOf(b.status) >= 0 ? b.status : MENU_STATUSES[0]
  };
  if (!item.nameTh) return json_({ status: 'error', message: 'Name TH is required' });
  if (item.price === null || !(item.price > 0)) return json_({ status: 'error', message: 'price must be more than 0' });
  if (Number.isNaN(item.deliveryPrice)) return json_({ status: 'error', message: 'bad delivery price' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const t = menuSourceTable_();
    if (!t) return json_({ status: 'error', message: 'Menu Master needs ID and Image URL columns' });
    const c = t.c, sh = t.sheet;
    if (c.cat < 0 || c.sub < 0 || c.th < 0 || c.price < 0 || c.status < 0) {
      return json_({ status: 'error', message: 'Menu Master is missing required columns' });
    }
    let lastIdRow = -1, maxNum = 0, knownPair = false, duplicate = false;
    for (let r = t.head + 1; r < t.values.length; r++) {
      const v = t.values[r], id = String(v[c.id]).trim();
      if (!id) continue;
      lastIdRow = r;
      const m = /^M(\d+)$/i.exec(id);
      if (m) maxNum = Math.max(maxNum, Number(m[1]));
      if (String(v[c.cat]).trim() === item.category && String(v[c.sub]).trim() === item.subcategory) knownPair = true;
      if (String(v[c.th]).trim() === item.nameTh) duplicate = true;
    }
    if (!knownPair) return json_({ status: 'error', message: 'unknown category' });
    if (duplicate && !b.allowDuplicate) return json_({ status: 'error', message: 'duplicate name' });
    if (lastIdRow < 0) return json_({ status: 'error', message: 'Menu Master has no menu rows' });

    const id = 'M' + String(maxNum + 1).padStart(3, '0');
    const width = t.values[t.head].length;
    const prevRow = lastIdRow + 1;          // 1-based row of the last menu item
    sh.insertRowAfter(prevRow);
    const newRow = prevRow + 1;
    const prev = sh.getRange(prevRow, 1, 1, width);
    const target = sh.getRange(newRow, 1, 1, width);
    prev.copyTo(target, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);

    const values = new Array(width).fill('');
    const put = (col, value) => { if (col >= 0) values[col] = value; };
    put(c.id, id);
    put(c.status, item.status);
    put(c.cat, item.category);
    put(c.sub, item.subcategory);
    put(c.th, item.nameTh);
    put(c.en, item.nameEn);
    put(c.zh, item.nameZh);
    put(c.price, item.price);
    put(c.delivery, item.deliveryPrice === null ? '' : item.deliveryPrice);
    put(c.notes, 'เพิ่มจาก dev mode ' + Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm'));
    target.setValues([values]);
    if (c.preview >= 0) {
      const f = sh.getRange(prevRow, c.preview + 1).getFormulaR1C1();
      if (f) sh.getRange(newRow, c.preview + 1).setFormulaR1C1(f);
    }
    const exported = extendMenuExport_(newRow);
    SpreadsheetApp.flush();
    return json_({
      status: 'success', exported: exported,
      item: {
        id: id, status: item.status, category: item.category, subcategory: item.subcategory,
        nameTh: item.nameTh, nameEn: item.nameEn, nameZh: item.nameZh,
        price: item.price, deliveryPrice: item.deliveryPrice
      }
    });
  } finally {
    lock.releaseLock();
  }
}


/** Hotel menu availability: source tab only; never write the ARRAYFORMULA export. */
const HOTEL_MENU_STATUS_CACHE = 'mana_hotel_menu_status_v1';
function hotelMenuStatusTable_() {
  const t = menuSourceTable_();
  if (!t || t.c.status < 0 || t.c.th < 0) throw new Error('Menu Master status columns are missing');
  const entries = [], ids = new Set();
  for (let r = t.head + 1; r < t.values.length; r++) {
    const v = t.values[r], id = String(v[t.c.id] || '').trim();
    if (!/^M\d+$/i.test(id)) continue;
    if (ids.has(id)) throw new Error('Duplicate menu ID in Master: ' + id);
    ids.add(id);
    entries.push({ id, name: String(v[t.c.th] || '').trim(),
      category: t.c.cat < 0 ? '' : String(v[t.c.cat] || '').trim(),
      status: String(v[t.c.status] || '').trim(), row: r + 1 });
  }
  if (!entries.length) throw new Error('Menu Master has no menu entries');
  return { t, entries };
}
function hotelMenuPublic_(entries) {
  return entries.map(({ id, name, category, status }) => ({ id, name, category, status }));
}
function hotelMenuCache_() {
  return typeof CacheService === 'undefined' ? null : CacheService.getScriptCache();
}
function cacheHotelMenuStatus_(entries) {
  const cache = hotelMenuCache_();
  if (cache) try { cache.put(HOTEL_MENU_STATUS_CACHE, JSON.stringify(hotelMenuPublic_(entries)), 15); } catch (e) { console.warn('Menu status cache failed'); }
}
function getHotelMenuAvailability_() {
  const cache = hotelMenuCache_();
  let saved = null;
  if (cache) try { saved = JSON.parse(cache.get(HOTEL_MENU_STATUS_CACHE) || 'null'); } catch (e) {}
  if (Array.isArray(saved) && saved.length) return saved;
  const entries = hotelMenuStatusTable_().entries;
  cacheHotelMenuStatus_(entries);
  return hotelMenuPublic_(entries);
}
// Called only after KDS authorization, under the same lock as order intake.
function setHotelMenuAvailability_(data) {
  if (!MENU_STATUSES.includes(data.status) || !MENU_STATUSES.includes(data.expectedStatus)) throw new Error('Invalid menu status');
  const { t, entries } = hotelMenuStatusTable_();
  const item = entries.find(i => i.id === String(data.id || '').trim());
  if (!item) throw new Error('Menu item was not found');
  if (!MENU_STATUSES.includes(item.status)) throw new Error('Menu status is managed in Menu Master');
  if (item.status !== data.expectedStatus) throw new Error('Menu status changed; refresh before saving');
  if (item.status !== data.status) {
    t.sheet.getRange(item.row, t.c.status + 1).setValue(data.status);
    SpreadsheetApp.flush();
    item.status = data.status;
    cacheHotelMenuStatus_(entries);
  }
  return json({ status: 'success', menus: hotelMenuPublic_(entries) });
}
// New Hotel QR sends stable item IDs. Legacy callers without IDs retain existing behavior.
function unavailableHotelItems_(data) {
  const items = Array.isArray(data.items) ? data.items : [];
  if (!items.some(item => item && item.id)) return [];
  const entries = hotelMenuStatusTable_().entries;
  const ready = new Set(entries.filter(i => i.status === 'พร้อมขาย').map(i => i.id));
  return items.filter(i => !i || !ready.has(String(i.id || '').trim())).map(i => ({
    id: String(i && i.id || '').trim(), name: String(i && (i.name || i.menu) || '').slice(0, 150)
  }));
}
