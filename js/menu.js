// Menu loading (Ratchayothin Menu_POS_Export → embedded snapshot) and category rules.
// Live rules match the digital flipbook: only Status "พร้อมขาย", in-house price,
// sheet Image URL, then verified Ratchayothin FoodStory fallbacks.
(function () {
  const C = window.CONFIG;
  const TIMEOUT_MS = 12000;
  const ON_SALE = 'พร้อมขาย';
  const PAUSED = 'งดขายชั่วคราว';
  // Another restaurant's FoodStory library. Never use these photos for Ratchayothin.
  const OTHER_RESTAURANT = '47f6102c-ca12-49bb-ace4-0f7cd19561b3';
  const RATCHAYOTHIN_HOST = '1d843830-1d8e-404c-b6ae-ef20152653ab';

  const ORDERED_CATEGORIES = window.MENU_CATEGORIES_ORDER || [
    'Recommend', 'โปรโมชัน', 'Pizza', 'Appetizer', 'Salad', 'Pasta', 'Steak',
    'ยำ', 'ทอด', 'ย่าง', 'ต้ม', 'ผัด', 'ข้าว', 'นู๊ดเดิ้ล', 'Cake & Bakery', 'น้ำ'
  ];
  const CAT_RANK = {};
  ORDERED_CATEGORIES.forEach((c, idx) => { CAT_RANK[c] = idx; });

  const PHOTO_FALLBACKS = window.RATCHAYOTHIN_PHOTO_FALLBACKS || {};

  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9&\u0E00-\u0E7F]+/g, ' ').trim();
  const cleanName = s => String(s || '').replace(/[\u200b\u200c\u200d\ufeff]/g, '').trim();

  function parseCSV(text) {
    const rows = [];
    let row = [], field = '', q = false;
    text = String(text).replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
        } else field += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(r => r.some(v => String(v).trim() !== ''));
  }

  function httpUrl(url) {
    const u = String(url || '').trim();
    if (!/^https?:\/\//i.test(u) || u.includes('***') || u.includes(OTHER_RESTAURANT)) return '';
    return u;
  }

  // Fallbacks are verified Ratchayothin photos only. Reject any other host.
  function fallbackPhoto(id) {
    const u = httpUrl(PHOTO_FALLBACKS[id]);
    return u && u.includes(RATCHAYOTHIN_HOST) ? u : '';
  }

  // Sheet Category / Subcategory → this app's chips. Unknown pairs become their own chip.
  function mapCategory(cat, sub, names) {
    const c = norm(cat);
    const s = norm(sub);
    const raw = String(names || '');

    if (c === 'best sellers' || c === 'recommend' || s.startsWith('recommendation')) return 'Recommend';
    if (s === 'pizza') return 'Pizza';
    if (s === 'appetizer' || s === 'dipping sauce') return 'Appetizer';
    if (s === 'salad') return 'Salad';
    if (s === 'pasta') return 'Pasta';
    if (s === 'steak') return 'Steak';
    if (s === 'yum' || s === 'ยำ') return 'ยำ';
    if (s === 'grilled' || s === 'ย่าง') return 'ย่าง';
    if (s === 'soup & curry' || s === 'ต้ม') return 'ต้ม';
    if (s.includes('wok') || (s.includes('stir') && s.includes('fry'))) {
      if (/ทอด|คั่วพริกเกลือ|คั่วกระเทียม|คางกุ้ง|crispy|salt\s*&?\s*chilli|garlic/i.test(raw)) return 'ทอด';
      return 'ผัด';
    }
    if ((s.includes('rice') && s.includes('noodle')) || s === 'rice' || s === 'noodles' || s === 'noodle' || s === 'ข้าว' || s === 'นู๊ดเดิ้ล') {
      if (/ก๋วยเตี๋ยว|ขนมจีน|ข้าวซอย|ผัดซีอิ๊ว|ผัดไทย|noodle|pad thai|khao soi/i.test(raw)) return 'นู๊ดเดิ้ล';
      if ((s.includes('noodle') && !s.includes('rice')) || s === 'นู๊ดเดิ้ล') return 'นู๊ดเดิ้ล';
      return 'ข้าว';
    }
    if (s.includes('cake') || s.includes('bakery') || s.includes('ceke') || c.includes('dessert')) return 'Cake & Bakery';
    if (c === 'promotion') return 'โปรโมชัน';
    // Soft drinks, tea, wine, beer, smoothie, matcha, kombucha, and ice service.
    if (c === 'beverage' || c === 'hot tea' || s === 'น้ำ') return 'น้ำ';
    return String(sub || cat || 'Other').replace(/[\u200b\u200c\u200d\ufeff]/g, '').trim() || 'Other';
  }

  function sheetRowsToMenu(rows) {
    if (!rows.length) throw new Error('Sheet CSV is empty');
    const head = rows[0].map(x => String(x).trim().toLowerCase());
    const col = name => {
      const i = head.indexOf(name.toLowerCase());
      if (i < 0) throw new Error('Missing column: ' + name);
      return i;
    };
    const idx = {
      id: col('ID'), status: col('Status'), cat: col('Category'), sub: col('Subcategory'),
      th: col('Name TH'), en: col('Name EN'), zh: col('Name CHI'),
      price: col('Price (THB)'), img: col('Image URL')
    };
    const cell = (r, k) => (r[idx[k]] == null ? '' : String(r[idx[k]]).trim());
    const items = [];
    rows.slice(1).forEach((r, n) => {
      const id = cell(r, 'id');
      if (!id) return;
      const status = cell(r, 'status');
      // แสดงเฉพาะเมนู "พร้อมขาย" และ "งดขายชั่วคราว" (เมนูงดขายจะขึ้นป้ายหมดชั่วคราวและล็อคปุ่มสั่ง); สถานะอื่นเช่น เลิกขาย ให้ซ่อน
      if (status !== ON_SALE && status !== PAUSED) return;
      const th = cleanName(cell(r, 'th'));
      const en = cleanName(cell(r, 'en'));
      const zh = cleanName(cell(r, 'zh'));
      const names = [th, en, zh].filter(Boolean).join(' ');
      const price = Number(cell(r, 'price').replace(/[^0-9.]/g, ''));
      items.push({
        id,
        desc: mapCategory(cell(r, 'cat'), cell(r, 'sub'), names),
        name: th && en && th !== en ? th + '-' + en : (th || en),
        name_th: th || en,
        name_en: en || '',
        name_zh: zh,
        price: Number.isFinite(price) ? price : 0,
        image: httpUrl(cell(r, 'img')) || fallbackPhoto(id),
        unavailable: status === PAUSED,
        seq: n
      });
    });
    return items;
  }

  // Recommended dishes keep desc 'Recommend' but also show in their dish tab
  // (e.g. Pizza Truffle Parma Ham appears under both แนะนำ and พิซซ่า).
  function alsoInFor(i) {
    if (!i || i.desc !== 'Recommend') return [];
    const t = [i.name, i.name_th, i.name_en, i.name_zh].filter(Boolean).join(' ');
    if (/pizza|พิซซ่า|披萨/i.test(t)) return ['Pizza'];
    if (/pasta|spaghetti|carbonara|พาสต้า|สปาเก็ตตี้|คาร์โบนาร่า|意面/i.test(t)) return ['Pasta'];
    if (/salad|สลัด|沙拉/i.test(t) && !/ยำ|แม่ชี|spicy/i.test(t)) return ['Salad'];
    if (/steak|สเต๊ก|สเต็ก|牛排/i.test(t) && !/salmon|fish|แซลมอน|ปลา/i.test(t)) return ['Steak'];
    return [];
  }

  function prepare(list) {
    const cleaned = list.filter(i => i && i.id).map(i => ({ ...i, alsoIn: alsoInFor(i) }));
    cleaned.sort((a, b) => {
      const ra = CAT_RANK[a.desc] != null ? CAT_RANK[a.desc] : 1000;
      const rb = CAT_RANK[b.desc] != null ? CAT_RANK[b.desc] : 1000;
      if (ra !== rb) return ra - rb;
      const sa = Number.isFinite(a.seq) ? a.seq : 0;
      const sb = Number.isFinite(b.seq) ? b.seq : 0;
      if (sa !== sb) return sa - sb;
      return String(a.id).localeCompare(String(b.id));
    });
    return cleaned;
  }

  function itemsFromCsv(text) {
    if (/^\s*<(!doctype|html)/i.test(text)) throw new Error('Sheet is not CSV');
    const items = prepare(sheetRowsToMenu(parseCSV(text)));
    if (!items.length) throw new Error('no on-sale items');
    return items;
  }

  // Map snapshot JSON (data/menuData.json) → same item shape the app uses.
  // menuData.json ไม่มีฟิลด์ seq ใช้ 0 (เรียงต่อด้วย id ใน prepare() แทน)
  function normalizeJsonItem(it) {
    return {
      id: String(it.id || '').trim(),
      desc: String(it.desc || '').trim(),
      name: String(it.name || '').trim(),
      name_th: String(it.name_th || it.name_en || it.name || '').trim(),
      name_en: String(it.name_en || '').trim(),
      name_zh: String(it.name_zh || '').trim(),
      price: Number(it.price) || 0,
      image: httpUrl(it.image) || '',
      unavailable: it.unavailable === true,
      seq: 0
    };
  }

  const MENU_CACHE_KEY = 'mana_menu_cache';
  // เมนูที่เก็บในมือถือแขกใช้ได้แค่วันเดียว (ตามวันที่เวลาไทย) ข้ามวันแล้วลบทิ้ง
  // ไทยไม่มีเวลาออมแสง จึงใช้ UTC+7 ได้ตรง
  const bangkokDay = ms => new Date(ms + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

  function readMenuCache() {
    try {
      const raw = localStorage.getItem(MENU_CACHE_KEY);
      if (!raw) return null;
      const c = JSON.parse(raw);
      if (!c || !Array.isArray(c.items) || !c.items.length || !c.ts || bangkokDay(c.ts) !== bangkokDay(Date.now())) {
        localStorage.removeItem(MENU_CACHE_KEY); // ของเมื่อวานหรือเสีย: ลบออก
        return null;
      }
      const items = prepare(c.items.map(it => ({ ...it, seq: it.seq == null ? 0 : it.seq })));
      if (!items.length) return null;
      return { items, source: 'cache' };
    } catch (e) {
      console.warn('menu cache read failed:', e.message);
      return null;
    }
  }

  function writeMenuCache(items) {
    try {
      localStorage.setItem(MENU_CACHE_KEY, JSON.stringify({ ts: Date.now(), items }));
    } catch (e) {
      console.warn('menu cache write failed:', e.message);
    }
  }

  async function loadMenu() {
    // ===== Cache-First / Stale-While-Revalidate =====
    // 1) แสดงจาก localStorage ทันที ถ้ามีและไม่หมดอายุ (ไม่ต้องรอเครือข่าย)
    const cached = readMenuCache();
    if (cached) {
      // อัปเดตจาก Google Sheets เบื้องหลัง แล้วเขียน localStorage ใหม่สำหรับครั้งถัดไป
      (async () => {
        try {
          const fresh = await fetchSheetMenu();
          if (fresh && fresh.items && fresh.items.length) {
            writeMenuCache(fresh.items);
            // ส่งเหตุการณ์ให้แอป render ซ้ำเมื่อมีข้อมูลใหม่
            window.dispatchEvent(new CustomEvent('mana-menu-updated', { detail: { items: fresh.items } }));
          }
        } catch (e) {
          console.warn('background menu refresh failed:', e.message);
        }
      })();
      return cached;
    }

    // 2) ไม่มี cache — พยายามดึงจาก Google Sheet ก่อน
    try {
      const fresh = await fetchSheetMenu();
      if (fresh && fresh.items && fresh.items.length) {
        writeMenuCache(fresh.items);
        return { items: fresh.items, source: 'sheet' };
      }
    } catch (e) {
      console.warn('Ratchayothin menu sheet failed:', e.message);
    }

    // 3) ชั้นสำรองกลาง: snapshot JSON
    try {
      const r = await fetch('data/menuData.json?_=' + Date.now(), {
        cache: 'no-store',
        credentials: 'omit'
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (j && Array.isArray(j.items) && j.items.length) {
        const items = prepare(j.items.map(normalizeJsonItem).filter(i => i.id));
        if (items.length) {
          writeMenuCache(items);
          return { items, source: 'json' };
        }
      }
      throw new Error('no items in json snapshot');
    } catch (e) {
      console.warn('Ratchayothin json snapshot failed, using embedded snapshot:', e.message);
    }

    // 4) Fallback embedded
    if (Array.isArray(window.MENU_FALLBACK) && window.MENU_FALLBACK.length) {
      const items = prepare(window.MENU_FALLBACK);
      writeMenuCache(items);
      return { items, source: 'fallback' };
    }
    throw new Error('menu unavailable');
  }

  async function fetchSheetMenu() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const sep = C.sheetCsvUrl.includes('?') ? '&' : '?';
      const r = await fetch(C.sheetCsvUrl + sep + '_=' + Date.now(), {
        signal: controller.signal,
        cache: 'no-store',
        credentials: 'omit'
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const items = itemsFromCsv(await r.text());
      return { items, source: 'sheet' };
    } finally {
      clearTimeout(timeout);
    }
  }

  async function fetchCloudPhotos() {
    const r = await fetch(C.appsScriptUrl + '?action=images&t=' + Date.now());
    const j = await r.json();
    return j && j.status === 'success' && j.images ? j.images : null;
  }

  const isRec = i => i && i.desc === 'Recommend';
  function selectFeaturedPicks(items, limit) {
    const maxItems = Number.isInteger(limit) ? Math.max(0, limit) : 8;
    if (!Array.isArray(items) || maxItems === 0) return [];

    const recommendations = items.filter(isRec);
    const prices = items.map(i => Number(i && i.price))
      .filter(price => Number.isFinite(price) && price > 0)
      .sort((a, b) => a - b);
    if (!prices.length) return recommendations.slice(0, maxItems);

    // The menu feed has no sales counts; use its Best Sellers tag as a popularity proxy.
    const highPriceThreshold = prices[Math.floor((prices.length - 1) * 0.75)];
    const premiumCandidates = items.filter(i =>
      i && !isRec(i) && Number(i.price) >= highPriceThreshold
    ).sort((a, b) => Number(b.price) - Number(a.price) ||
      String(a.id).localeCompare(String(b.id)));

    const picks = [];
    const seen = new Set();
    const append = list => list.forEach(item => {
      if (item && !seen.has(item.id) && picks.length < maxItems) {
        seen.add(item.id);
        picks.push(item);
      }
    });
    const premiumSlots = Math.floor(maxItems / 2);
    append(recommendations.slice(0, maxItems - premiumSlots));
    append(premiumCandidates.slice(0, premiumSlots));
    append(recommendations.slice(maxItems - premiumSlots));
    append(premiumCandidates.slice(premiumSlots));
    return picks;
  }
  const rotateCW = i => /brownie|tiramisu/i.test((i.name_en || '') + ' ' + (i.name || ''));

  const STATIONS = [
    { id: 'KITCHEN', printer: 'Kitchen' },
    { id: 'PIZZA', printer: 'Pizza' },
    { id: 'BAR', printer: 'Bar' }
  ];

  function stationOf(i) {
    if (!i) return 'KITCHEN';
    const rawStation = String(i.station || '').trim().toUpperCase();
    if (rawStation === 'KITCHEN' || rawStation === 'PIZZA' || rawStation === 'BAR') return rawStation;
    const cat = norm(i.desc || '');
    const text = [i.name, i.name_th, i.name_en, i.name_zh].filter(Boolean).join(' ');
    if (cat === 'pizza' || /pizza|พิซซ่า|披萨/i.test(text)) return 'PIZZA';
    if (cat === 'น้ำ' || cat.includes('cake') || cat.includes('bakery') || cat.includes('beverage') || cat.includes('drink')) return 'BAR';
    if (cat === 'recommend' && /(เค้ก|บราวนี่|ทีรามิสุ|เบเกอรี่|กาแฟ|โซดา|น้ำแร่|น้ำเปล่า|เบียร์|ไวน์|\b(cake|brownie|tiramisu|cheesecake|bakery|wine|beer|coffee|tea|latte|matcha|soda|smoothie|juice|kombucha)\b)/i.test(text)) return 'BAR';
    return 'KITCHEN';
  }

  function modifiersFor(item) {
    const mods = (C && C.modifiers) || {};
    if (!item) return [];
    const desc = String(item.desc || '').trim();
    const names = [item.name, item.name_th, item.name_en].filter(Boolean).join(' ');
    const list = [];

    if ((desc === 'Steak' || /สเต๊ก|สเต็ก|\bsteak\b|พิคานย่า|picanha|วากิว|wagyu/i.test(names)) && !/แซลมอน|ปลากะพง|salmon|sea bass|fish/i.test(names)) {
      if (mods.doneness) list.push(mods.doneness);
    }
    if (stationOf(item) === 'PIZZA') {
      if (mods.addons_pizza) list.push(mods.addons_pizza);
    }
    if (['ยำ', 'ต้ม', 'ผัด', 'ข้าว', 'นู๊ดเดิ้ล'].includes(desc) || (/ข้าวคลุก|ข้าวซอย|ข้าวแมว|เนื้อย่างแม่ชี|ก๋วยเตี๋ยว|ขนมจีน/i.test(names))) {
      if (mods.spice) list.push(mods.spice);
      if (['ข้าว', 'ผัด', 'นู๊ดเดิ้ล'].includes(desc) || /ข้าว|ผัด/i.test(names)) {
        if (mods.addons_thai) list.push(mods.addons_thai);
      }
    }
    if (desc === 'น้ำ') {
      const isAlcoholOrPlain = /(น้ำเปล่า|น้ำแร่|น้ำแข็ง|โซดาเปล่า|โค้ก|สไปรท์|เป๊ปซี่|ชเวปส์|เบียร์|ไวน์|วิสกี้|โซจู|\b(water|mineral|ice|beer|singha|chang|heineken|asahi|hoegaarden|wine|chardonnay|cabernet|merlot|shiraz|sauvignon|prosecco|champagne|bourbon|whisky|whiskey|gin|vodka|coke|sprite|schweppes)\b)/i.test(names);
      const isHotOnly = /(ร้อน|\bhot\b)/i.test(names) && !/(เย็น|\biced?\b|ปั่น|smoothie)/i.test(names);
      if (!isAlcoholOrPlain) {
        if (mods.sweetness) list.push(mods.sweetness);
        if (!isHotOnly && mods.ice) list.push(mods.ice);
      }
    }
    return list;
  }

  window.Menu = {
    loadMenu, fetchCloudPhotos, itemsFromCsv, isRec, selectFeaturedPicks, rotateCW, stationOf, modifiersFor, prepare,
    STATIONS, ORDERED_CATEGORIES, ON_SALE, PAUSED
  };
})();
