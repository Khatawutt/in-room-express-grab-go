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
const MENU_UNAVAILABLE_PROPERTY = 'MENU_UNAVAILABLE_JSON';
const MENU_UNAVAILABLE_CACHE_KEY = 'mana_menu_unavailable_v1';
const MENU_UNAVAILABLE_CACHE_SEC = 60;
const MENU_AVAILABILITY_LOG_SHEET_NAME = 'Menu Availability Log';
const MENU_AVAILABILITY_LOG_HEADERS = ['Timestamp', 'Menu ID', 'Menu Name', 'Status', 'By', 'Screen'];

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
    if (item.status === MENU_STATUSES[1]) {
      const currentLocked = unavailableMenuIds_(true);
      if (currentLocked.indexOf(id) < 0) saveUnavailableMenuIds_(currentLocked.concat([id]));
    }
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

function menuUnavailableCache_() {
  return typeof CacheService === 'undefined' ? null : CacheService.getScriptCache();
}

function normalizeMenuIdList_(list) {
  if (!Array.isArray(list)) return [];
  const seen = Object.create(null);
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const id = String(list[i] || '').trim();
    if (!id || seen[id]) continue;
    seen[id] = true;
    out.push(id);
  }
  out.sort();
  return out;
}

function saveUnavailableMenuIds_(ids) {
  const clean = normalizeMenuIdList_(ids);
  const raw = JSON.stringify({ ids: clean, updatedAt: new Date().toISOString() });
  try {
    if (typeof PropertiesService !== 'undefined') {
      const props = PropertiesService.getScriptProperties();
      if (props && typeof props.setProperty === 'function') {
        props.setProperty(MENU_UNAVAILABLE_PROPERTY, raw);
      }
    }
  } catch (error) {
    console.error('Cannot write ' + MENU_UNAVAILABLE_PROPERTY + ': ' + error.message);
  }
  try {
    const cache = menuUnavailableCache_();
    if (cache) cache.put(MENU_UNAVAILABLE_CACHE_KEY, raw, MENU_UNAVAILABLE_CACHE_SEC);
  } catch (error) {
    console.error('Cannot cache ' + MENU_UNAVAILABLE_CACHE_KEY + ': ' + error.message);
  }
  return clean;
}

// อ่านรายการ Menu ID ที่ล็อค "งดขายชั่วคราว" อยู่ (ใช้ cache 60 วิ เพื่อไม่กินโควตา Script Properties)
// ถ้าอ่านไม่ได้คืน [] เพื่อไม่ให้ KDS หรือการรับออเดอร์ล่มตาม
function unavailableMenuIds_(fresh) {
  try {
    const cache = menuUnavailableCache_();
    let raw = cache && !fresh ? cache.get(MENU_UNAVAILABLE_CACHE_KEY) : null;
    if (!raw && typeof PropertiesService !== 'undefined') {
      const props = PropertiesService.getScriptProperties();
      if (props && typeof props.getProperty === 'function') {
        raw = props.getProperty(MENU_UNAVAILABLE_PROPERTY);
      }
      if (raw && cache) cache.put(MENU_UNAVAILABLE_CACHE_KEY, raw, MENU_UNAVAILABLE_CACHE_SEC);
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return normalizeMenuIdList_(Array.isArray(parsed) ? parsed : (parsed && parsed.ids));
  } catch (error) {
    console.error('Cannot read ' + MENU_UNAVAILABLE_PROPERTY + ': ' + error.message);
    return [];
  }
}

function guessMenuStation_(cat, sub, names) {
  const c = String(cat || '').trim().toLowerCase();
  const s = String(sub || '').trim().toLowerCase();
  const text = String(names || '');
  if (s === 'pizza' || /pizza|พิซซ่า|披萨/i.test(text)) return 'PIZZA';
  if (c === 'beverage' || c === 'hot tea' || c.indexOf('dessert') >= 0 || s.indexOf('cake') >= 0 || s.indexOf('bakery') >= 0 || s.indexOf('ceke') >= 0 || s === 'น้ำ') {
    return 'BAR';
  }
  if ((c === 'best sellers' || s.indexOf('recommendation') === 0) && /(เค้ก|บราวนี่|ทีรามิสุ|เบเกอรี่|กาแฟ|โซดา|น้ำแร่|น้ำเปล่า|เบียร์|ไวน์|\b(cake|brownie|tiramisu|cheesecake|bakery|wine|beer|coffee|tea|latte|matcha|soda|smoothie|juice|kombucha)\b)/i.test(text)) {
    return 'BAR';
  }
  return 'KITCHEN';
}

function menuDisplayCategory_(cat, sub, names) {
  const c = String(cat || '').trim().toLowerCase();
  const s = String(sub || '').trim().toLowerCase();
  const text = String(names || '');
  if (c === 'best sellers' || c === 'recommend' || s.indexOf('recommendation') === 0) return 'Recommend';
  if (s === 'pizza') return 'Pizza';
  if (s === 'appetizer' || s === 'dipping sauce') return 'Appetizer';
  if (s === 'salad') return 'Salad';
  if (s === 'pasta') return 'Pasta';
  if (s === 'steak') return 'Steak';
  if (s === 'yum' || s === 'ยำ') return 'ยำ';
  if (s === 'grilled' || s === 'ย่าง') return 'ย่าง';
  if (s === 'soup & curry' || s === 'ต้ม') return 'ต้ม';
  if (s.indexOf('wok') >= 0 || (s.indexOf('stir') >= 0 && s.indexOf('fry') >= 0)) {
    if (/ทอด|คั่วพริกเกลือ|คั่วกระเทียม|คางกุ้ง|crispy|salt\s*&?\s*chilli|garlic/i.test(text)) return 'ทอด';
    return 'ผัด';
  }
  if ((s.indexOf('rice') >= 0 && s.indexOf('noodle') >= 0) || s === 'rice' || s === 'noodles' || s === 'noodle' || s === 'ข้าว' || s === 'นู๊ดเดิ้ล') {
    if (/ก๋วยเตี๋ยว|ขนมจีน|ข้าวซอย|ผัดซีอิ๊ว|ผัดไทย|noodle|pad thai|khao soi/i.test(text)) return 'นู๊ดเดิ้ล';
    if ((s.indexOf('noodle') >= 0 && s.indexOf('rice') < 0) || s === 'นู๊ดเดิ้ล') return 'นู๊ดเดิ้ล';
    return 'ข้าว';
  }
  if (s.indexOf('cake') >= 0 || s.indexOf('bakery') >= 0 || s.indexOf('ceke') >= 0 || c.indexOf('dessert') >= 0) return 'Cake & Bakery';
  if (c === 'promotion') return 'โปรโมชัน';
  if (c === 'beverage' || c === 'hot tea' || s === 'น้ำ') return 'น้ำ';
  return String(sub || cat || 'Other').trim() || 'Other';
}

function logMenuAvailability_(changes, by, screen) {
  if (!changes || !changes.length) return;
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss || typeof ss.getSheetByName !== 'function') return;
    let sheet = ss.getSheetByName(MENU_AVAILABILITY_LOG_SHEET_NAME);
    if (!sheet && typeof ss.insertSheet === 'function') {
      sheet = ss.insertSheet(MENU_AVAILABILITY_LOG_SHEET_NAME);
      sheet.appendRow(MENU_AVAILABILITY_LOG_HEADERS);
    }
    if (!sheet) return;
    const now = new Date();
    changes.forEach(entry => {
      sheet.appendRow([now, entry.id, entry.nameTh || entry.id, entry.status, by || '', screen || '']);
    });
  } catch (error) {
    console.error('Menu availability log failed: ' + error.message);
  }
}

/** GET ?action=getMenuAdmin → คืนรายการเมนูทั้งหมดจากแท็บต้นฉบับ (พร้อมขาย + งดขายชั่วคราว) และซิงก์ unavailableMenuIds */
function handleGetMenuAdmin_() {
  const t = menuSourceTable_();
  if (!t) return json_({ status: 'error', message: 'Menu Master needs ID and Image URL columns' });
  const c = t.c;
  if (c.status < 0 || c.th < 0 || c.price < 0) {
    return json_({ status: 'error', message: 'Menu Master is missing required columns' });
  }
  const items = [];
  const unavailableIds = [];
  for (let r = t.head + 1; r < t.values.length; r++) {
    const v = t.values[r];
    const id = String(v[c.id] || '').trim();
    if (!id) continue;
    const status = String(v[c.status] || '').trim();
    if (MENU_STATUSES.indexOf(status) < 0) continue;
    const cat = c.cat >= 0 ? String(v[c.cat] || '').trim() : '';
    const sub = c.sub >= 0 ? String(v[c.sub] || '').trim() : '';
    const nameTh = c.th >= 0 ? String(v[c.th] || '').trim() : '';
    const nameEn = c.en >= 0 ? String(v[c.en] || '').trim() : '';
    const nameZh = c.zh >= 0 ? String(v[c.zh] || '').trim() : '';
    const rawPrice = c.price >= 0 ? Number(String(v[c.price] || '').replace(/[^0-9.]/g, '')) : 0;
    const price = Number.isFinite(rawPrice) ? rawPrice : 0;
    const image = c.img >= 0 ? String(v[c.img] || '').trim() : '';
    const names = [nameTh, nameEn, nameZh].filter(Boolean).join(' ');
    const displayName = nameTh && nameEn && nameTh !== nameEn ? (nameTh + '-' + nameEn) : (nameTh || nameEn || id);
    const unavailable = status === MENU_STATUSES[1];
    if (unavailable) unavailableIds.push(id);
    items.push({
      id: id,
      status: status,
      unavailable: unavailable,
      category: cat,
      subcategory: sub,
      desc: menuDisplayCategory_(cat, sub, names),
      name: displayName,
      nameTh: nameTh || nameEn || id,
      nameEn: nameEn,
      nameZh: nameZh,
      price: price,
      image: image,
      station: guessMenuStation_(cat, sub, names)
    });
  }
  const synced = saveUnavailableMenuIds_(unavailableIds);
  return json_({
    status: 'success',
    items: items,
    unavailableIds: synced,
    availableCount: items.length - synced.length,
    unavailableCount: synced.length
  });
}

function menuAdminAuthorized_(b) {
  if (devAuthorized_(b)) return true;
  if (typeof PropertiesService === 'undefined') return false;
  const expected = PropertiesService.getScriptProperties().getProperty('KDS_ACTION_TOKEN');
  return !!(expected && String((b && b.token) || '') === expected);
}

/**
 * POST {action:'setMenuStatus', token, id, status}
 *   หรือ {action:'setMenuStatus', token, updates:[{id, status}, ...]}
 *   หรือ {action:'setMenuStatus', token, unlockAll:true}
 * → อัปเดตคอลัมน์ Status ในแท็บต้นฉบับ + ซิงก์ MENU_UNAVAILABLE_JSON ให้หน้าเว็บลูกค้าเห็นทันที
 */
function handleSetMenuStatus_(b) {
  if (!menuAdminAuthorized_(b)) return json_({ status: 'error', message: 'KDS authorization failed' });

  const requested = Object.create(null);
  const unlockAll = !!(b && b.unlockAll === true);
  if (!unlockAll) {
    const rawList = Array.isArray(b && b.updates)
      ? b.updates
      : (b && b.id ? [{ id: b.id, status: b.status }] : []);
    if (!rawList.length) return json_({ status: 'error', message: 'Menu ID and status are required' });
    for (let i = 0; i < rawList.length; i++) {
      const entry = rawList[i] || {};
      const id = String(entry.id || '').trim();
      const rawStatus = String(entry.status || '').trim();
      const status = (rawStatus === 'available' || rawStatus === MENU_STATUSES[0]) ? MENU_STATUSES[0]
        : (rawStatus === 'unavailable' || rawStatus === 'locked' || rawStatus === MENU_STATUSES[1]) ? MENU_STATUSES[1]
          : '';
      if (!/^[A-Za-z0-9_-]{1,20}$/.test(id)) return json_({ status: 'error', message: 'bad id' });
      if (!status) return json_({ status: 'error', message: 'Status must be พร้อมขาย or งดขายชั่วคราว' });
      requested[id] = status;
    }
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const t = menuSourceTable_();
    if (!t) return json_({ status: 'error', message: 'Menu Master needs ID and Image URL columns' });
    const c = t.c, sh = t.sheet;
    if (c.status < 0) return json_({ status: 'error', message: 'Menu Master is missing Status column' });

    const rowById = Object.create(null);
    const unavailableSet = Object.create(null);
    for (let r = t.head + 1; r < t.values.length; r++) {
      const v = t.values[r];
      const id = String(v[c.id] || '').trim();
      if (!id) continue;
      const st = String(v[c.status] || '').trim();
      rowById[id] = { row: r + 1, status: st, nameTh: c.th >= 0 ? String(v[c.th] || '').trim() : id };
      if (st === MENU_STATUSES[1]) unavailableSet[id] = true;
    }

    const changes = [];
    if (unlockAll) {
      Object.keys(unavailableSet).forEach(id => {
        const info = rowById[id];
        if (!info) return;
        sh.getRange(info.row, c.status + 1).setValue(MENU_STATUSES[0]);
        delete unavailableSet[id];
        changes.push({ id: id, nameTh: info.nameTh, status: MENU_STATUSES[0] });
      });
    } else {
      const reqIds = Object.keys(requested);
      for (let i = 0; i < reqIds.length; i++) {
        if (!rowById[reqIds[i]]) return json_({ status: 'error', message: 'menu id not found: ' + reqIds[i] });
      }
      reqIds.forEach(id => {
        const info = rowById[id];
        const nextStatus = requested[id];
        if (info.status !== nextStatus) {
          sh.getRange(info.row, c.status + 1).setValue(nextStatus);
          changes.push({ id: id, nameTh: info.nameTh, status: nextStatus });
        }
        if (nextStatus === MENU_STATUSES[1]) unavailableSet[id] = true;
        else delete unavailableSet[id];
      });
    }

    const unavailableIds = saveUnavailableMenuIds_(Object.keys(unavailableSet));
    if (changes.length) {
      logMenuAvailability_(changes, String((b && b.by) || '').trim().slice(0, 60), String((b && b.screen) || 'KDS').trim().slice(0, 40));
    }
    SpreadsheetApp.flush();
    return json_({
      status: 'success',
      changedCount: changes.length,
      changes: changes,
      unavailableIds: unavailableIds
    });
  } finally {
    lock.releaseLock();
  }
}

