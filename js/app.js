// MANA In-Room Dining — Production app (11:00-21:00 strict hours + manabkk.com promo, Modifiers, Free Slip Mini-QR, Station Slips, Order History, PWA)
(function () {
  'use strict';

  const C = window.CONFIG, I18N = window.I18N;
  const STAGED_KEY = 'mana_menu_imgs', CART_KEY = 'mana_cart', LANG_KEY = 'mana_lang';
  const SKIN_KEY = 'mana_skin', ACCENT_KEY = 'mana_accent';
  const ROOM_KEY = 'mana_room', GUEST_KEY = 'mana_guest', PHONE_KEY = 'mana_phone';
  const DEV_FLAG = 'mana_dev_active', DEV_CRED = 'mana_dev_cred';
  const LAST_KEY = 'mana_last_order', HISTORY_KEY = 'mana_order_history', LOCAL_SALES_KEY = 'mana_local_sales';
  // Owner 2026-12-13: guests must not see the "My orders" button or the recent-orders popup.
  // Set to true (and remove the <style id="order-history-off"> line in index.html) to bring it back.
  const SHOW_ORDER_HISTORY = false;

  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clean = s => String(s || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F3FB}-\u{1F3FF}\uFE0F]/gu, '').trim();
  // ราคาเต็มบาทแสดงไม่มีทศนิยม ยอดที่มีสตางค์ (หลังคิด VAT) แสดง 2 ตำแหน่งเสมอ
  const baht = n => '฿' + (Number.isInteger(Number(n)) ? Number(n).toLocaleString('en-US') : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const fixed = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const store = {
    get(area, k, def) { try { const v = window[area].getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(area, k, v) { try { window[area].setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(area, k) { try { window[area].removeItem(k); } catch (e) { /* ignore */ } }
  };
  function newOrderId() {
    const d = new Date(), z = n => String(n).padStart(2, '0');
    return 'MN' + String(d.getFullYear()).slice(2) + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + '-' + Math.random().toString(36).slice(2, 5).toUpperCase();
  }
  const ICON = {
    search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
    left: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
    right: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
    minus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
    plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
    close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    upload: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>',
    print: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/></svg>',
    download: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>',
    camera: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>'
  };

  const params = new URLSearchParams(location.search);
  const qrRoom = (params.get('room') || '').trim();
  const initialLang = (() => {
    const p = params.get('lang'), saved = store.get('localStorage', LANG_KEY, null);
    const hasLang = v => !!v && Object.prototype.hasOwnProperty.call(I18N, v);
    if (hasLang(p)) return p;
    if (hasLang(saved)) return saved;
    const n = (navigator.language || 'en').toLowerCase();
    return n.startsWith('th') ? 'th' : n.startsWith('zh') ? 'zh' : 'en';
  })();

  const validSkins = ['dark', 'classical', 'original', 'emerald'];
  const initialSkin = (() => {
    const p = params.get('theme'), saved = store.get('localStorage', SKIN_KEY, null);
    if (validSkins.includes(p)) return p;
    if (validSkins.includes(saved)) return saved;
    return 'dark';
  })();
  const initialAccent = store.get('localStorage', ACCENT_KEY, '');
  const SKIN_BG = { dark: '#141312', classical: '#f3f2f2', original: '#f8f9fa', emerald: '#0f1c18' };

  function hydrateOrder(raw) {
    if (!raw || !raw.orderId || !Array.isArray(raw.items)) return null;
    return { ...raw, time: raw.time ? new Date(raw.time) : new Date() };
  }
  const savedHistory = (store.get('localStorage', HISTORY_KEY, []) || []).map(hydrateOrder).filter(Boolean);
  const savedLast = hydrateOrder(store.get('localStorage', LAST_KEY, null));

  function parseTimeMinutes(value) {
    const [h, m] = String(value || '0:0').split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  }
  // Wait for the server clock; offline/old backend must not expose a payable checkout.
  let serverClock = null;
  function trustedNowMs() {
    if (!serverClock) return null;
    const elapsed = performance.now() - serverClock.monotonicMs;
    if (elapsed < 0 || elapsed > 90000) return null;
    return serverClock.serverMs + elapsed;
  }
  function bangkokMinutesNow() {
    const trusted = trustedNowMs();
    if (trusted == null) return -1;
    try {
      const tz = (C.orderHours && C.orderHours.timeZone) || 'Asia/Bangkok';
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }).formatToParts(new Date(trusted));
      const vals = {};
      parts.forEach(p => { if (p.type === 'hour' || p.type === 'minute') vals[p.type] = Number(p.value); });
      if (Number.isFinite(vals.hour) && Number.isFinite(vals.minute)) return (vals.hour % 24) * 60 + vals.minute;
    } catch (e) { /* fallback UTC+7 */ }
    const bkk = new Date(trusted + 7 * 3600 * 1000);
    return bkk.getUTCHours() * 60 + bkk.getUTCMinutes();
  }
  function orderHoursLabel() {
    return C.orderHours ? `${C.orderHours.open} – ${C.orderHours.close}` : '11:00 – 21:00';
  }
  function isOrderHoursOpen() {
    if (!C.orderHours) return true;
    const now = bangkokMinutesNow();
    return now >= parseTimeMinutes(C.orderHours.open) && now < parseTimeMinutes(C.orderHours.close);
  }
  function minutesUntilClose() {
    if (!C.orderHours) return null;
    const now = bangkokMinutesNow();
    const openMin = parseTimeMinutes(C.orderHours.open);
    const closeMin = parseTimeMinutes(C.orderHours.close);
    if (now < openMin || now >= closeMin) return null;
    return closeMin - now;
  }
  // No paid-order grace after daily close.
  // สถานะรับออร์เดอร์:
  // 'closed-day' ปิดรอบการขายวันนี้แล้ว
  // 'hours' นอกเวลาทำการ · 'open' รับปกติ · 'grace' ร้านเพิ่งกดพักรับ (รับเฉพาะที่โอนแนบสลิป) · 'paused' พักรับ
  // หน้าเว็บใช้แสดงผลเท่านั้น เซิร์ฟเวอร์เป็นผู้ตัดสินจริงตอนส่งออร์เดอร์
  function orderGate() {
    if (S.todayClosed) return 'closed-day';
    if (!isOrderHoursOpen()) return 'hours';
    if (!S.intake || S.intake.open) return 'open';
    return Date.now() < S.intake.graceEndsAt ? 'grace' : 'paused';
  }
  const canOrder = () => orderGate() === 'open';
  const canSubmitPaid = () => orderGate() === 'grace' && S.pay === 'qr' && !!S.slip;
  const canReportAfterHoursSlip = () => ['hours', 'closed-day', 'paused'].includes(orderGate()) && S.pay === 'qr' && !!S.slip;
  const canCheckout = () => ['open', 'grace'].includes(orderGate()) || (['paused', 'hours', 'closed-day'].includes(orderGate()) && S.pay === 'qr');
  function isItemUnavailable(item) {
    if (!item) return false;
    if (S.unavailableLoaded) return S.unavailableIds.has(item.id);
    return item.unavailable === true;
  }
  function applyIntake(state, elapsedMs = 0) {
    if (!state || typeof state.open !== 'boolean') return;
    if (Number.isFinite(state.serverNowMs) && state.serverNowMs > 0) serverClock = { serverMs: state.serverNowMs + Math.max(0, elapsedMs), monotonicMs: performance.now() };
    S.intake = { open: state.open, graceEndsAt: Date.now() + (Number(state.graceSecondsLeft) || 0) * 1000 };
    if (typeof state.todayClosed === 'boolean') S.todayClosed = state.todayClosed;
    if (Array.isArray(state.unavailableMenuIds)) {
      const nextIds = new Set(state.unavailableMenuIds.map(x => String(x || '').trim()).filter(Boolean));
      const changed = !S.unavailableLoaded || nextIds.size !== S.unavailableIds.size
        || [...nextIds].some(id => !S.unavailableIds.has(id));
      S.unavailableIds = nextIds;
      S.unavailableLoaded = true;
      if (changed) { picksKey = ''; render(); }
    }
  }
  // Daily scheduled closure: a prominent, localized notice based on the trusted Bangkok clock.
  // Do not display a scheduled-close claim until the server time is known.
  const DAILY_CLOSED_NOTICE = {
    th: {
      badge: 'ปิดรับออเดอร์', title: 'ไม่สามารถสั่งอาหารได้',
      intro: 'ห้องอาหารปิดรับออเดอร์โรงแรมประจำวันแล้ว',
      warning: 'กรุณาอย่าชำระเงินหรือสแกน QR เพื่อป้องกันการเสียเงินโดยไม่ได้รับอาหาร',
      reopen: (time, tomorrow) => 'เปิดรับออเดอร์อีกครั้ง ' + time + ' น. ' + (tomorrow ? 'ของวันถัดไป' : 'วันนี้'),
      refund: 'ระบบไม่สามารถคืนเงินอัตโนมัติหลังเวลาปิดได้ หากชำระเงินแล้ว กรุณาเก็บหลักฐานการโอนและติดต่อเจ้าหน้าที่เพื่อตรวจสอบ',
      confirm: 'เข้าใจแล้ว', paid: 'ชำระไปแล้ว? แจ้งเจ้าหน้าที่', hourSuffix: ' น.'
    },
    en: {
      badge: 'ORDERING CLOSED', title: 'Orders are now closed',
      intro: 'The restaurant is closed for in-room dining orders.',
      warning: 'Please do not pay or scan a payment QR code. This protects you from paying for food we cannot prepare.',
      reopen: (time, tomorrow) => 'Ordering resumes at ' + time + ' ' + (tomorrow ? 'tomorrow' : 'today') + ' (Bangkok time).',
      refund: 'Automatic refunds are unavailable after closing. If you have already paid, please keep your payment receipt and contact our staff for assistance.',
      confirm: 'I understand', paid: 'Already paid? Contact staff', hourSuffix: ''
    },
    zh: {
      badge: '点餐服务已关闭', title: '暂时无法点餐',
      intro: '餐厅今日的客房送餐点餐服务已结束。',
      warning: '请勿付款或扫描付款二维码，以免付款后无法收到餐品。',
      reopen: (time, tomorrow) => (tomorrow ? '明天' : '今天') + ' ' + time + ' 恢复点餐（曼谷时间）。',
      refund: '停止营业后系统无法自动退款。如已付款，请保留付款凭证并联系工作人员核实。',
      confirm: '我已了解', paid: '已付款？请联系工作人员', hourSuffix: ''
    }
  };
  let dailyNoticeAcknowledged = '';
  function dailyClosedWindow() {
    const now = trustedNowMs();
    if (now == null || !C.orderHours) return null;
    const min = bangkokMinutesNow();
    if (min < 0) return null;
    const open = parseTimeMinutes(C.orderHours.open), close = parseTimeMinutes(C.orderHours.close);
    if (min >= open && min < close) return null;
    const tomorrow = min >= close;
    // Bangkok uses UTC+7 throughout the year. Key by the next opening date so a dismissal
    // persists through midnight on the same page, but never suppresses the following day's closure.
    const nextOpening = new Date(now + 7 * 3600000 + (tomorrow ? 86400000 : 0));
    return { key: nextOpening.toISOString().slice(0, 10), tomorrow, open: C.orderHours.open, close: C.orderHours.close };
  }
  function dailyClosedCopy(windowInfo) {
    const copy = DAILY_CLOSED_NOTICE[S.lang] || DAILY_CLOSED_NOTICE.en;
    return { ...copy, reopenText: copy.reopen(windowInfo.open, windowInfo.tomorrow) };
  }
  function closeDailyNotice(acknowledge) {
    const dialog = $('#daily-closed-notice');
    if (!dialog || !dialog.open) return;
    if (acknowledge) dailyNoticeAcknowledged = dialog.dataset.windowKey || '';
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }
  function createDailyNotice() {
    const style = document.createElement('style');
    style.id = 'daily-closed-notice-style';
    style.textContent = `
      #daily-closed-notice {
        box-sizing:border-box; width:min(450px,calc(100vw - 26px)); max-height:calc(100dvh - 24px);
        position:fixed; inset:0; margin:auto; overflow:auto; padding:22px 18px;
        border:2px solid #b93828; border-radius:22px; color:#2c211e; background:#fffdf9;
        box-shadow:0 20px 80px rgba(0,0,0,.45); font:inherit; text-align:center; z-index:10000;
        color-scheme:light;
      }
      #daily-closed-notice:not([open]) { display:none; }
      #daily-closed-notice::backdrop { background:rgba(0,0,0,.78); }
      body:has(#daily-closed-notice[open]) { overflow:hidden; }
      #daily-closed-notice * { box-sizing:border-box; }
      #daily-closed-notice .dcn-badge { display:inline-block; background:#b93828;color:white;border-radius:999px;padding:6px 16px;font-size:12px;font-weight:800;letter-spacing:.05em; }
      #daily-closed-notice .dcn-icon {display:grid;place-items:center;height:48px;width:48px;margin:12px auto 7px;background:#b93828;color:white;border-radius:50%;font:800 30px/1 system-ui,sans-serif;}
      #daily-closed-notice h2 {color:#2c211e;font:inherit;font-weight:800;font-size:clamp(20px,5vw,25px);line-height:1.35;margin:8px 0 2px;}
      #daily-closed-notice .dcn-time {font-size:40px;font-weight:900;color:#b93828;line-height:1.2;}
      #daily-closed-notice .dcn-intro {font-size:14px;line-height:1.5;margin:10px 0 13px;color:#453a34;}
      #daily-closed-notice .dcn-warning {padding:12px;background:#ffede5;color:#85291b;border:1px solid #e3a79a;border-radius:12px;font-size:15px;line-height:1.55;font-weight:800;}
      #daily-closed-notice .dcn-reopen {font-size:16px;color:#a92c1e;line-height:1.45;font-weight:800;margin:14px 0 10px;}
      #daily-closed-notice .dcn-refund {font-size:13px;line-height:1.55;color:#55463e;margin:0 0 15px;}
      #daily-closed-notice button {font:inherit;cursor:pointer;min-height:46px;border-radius:12px;width:100%;font-weight:800;}
      #daily-closed-notice .dcn-ack {background:#b93828;color:white;border:0;padding:12px;}
      #daily-closed-notice .dcn-paid {background:transparent;border:0;color:#84291f;text-decoration:underline;text-underline-offset:3px;font-size:13px;padding:9px 4px 0;}
      #daily-closed-notice button:focus-visible {outline:3px solid #1d527b;outline-offset:3px;}
      @media (max-height:600px) { #daily-closed-notice {padding:14px 16px;max-height:calc(100vh - 16px);} #daily-closed-notice .dcn-icon{height:36px;width:36px;margin:7px auto;font-size:23px;} #daily-closed-notice .dcn-time{font-size:32px;} }
    `;
    document.head.append(style);
    const dialog = document.createElement('dialog');
    dialog.id = 'daily-closed-notice';
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'dcn-title');
    dialog.setAttribute('aria-describedby', 'dcn-warning');
    dialog.addEventListener('cancel', e => { e.preventDefault(); closeDailyNotice(true); });
    document.body.append(dialog);
    return dialog;
  }
  function renderDailyClosedNotice() {
    const info = dailyClosedWindow();
    if (!info) {
      // A temporarily stale clock must not silently dismiss an already-visible warning.
      if (trustedNowMs() != null) closeDailyNotice(false);
      return;
    }
    // Do not interrupt an existing order receipt or an in-flight submission.
    if (S.screen === 'receipt' || S.sending) { closeDailyNotice(false); return; }
    if (dailyNoticeAcknowledged === info.key) return;
    const dialog = $('#daily-closed-notice') || createDailyNotice();
    const lang = S.lang;
    if (dialog.dataset.windowKey !== info.key || dialog.dataset.lang !== lang || dialog.dataset.tomorrow !== String(info.tomorrow)) {
      dialog.dataset.windowKey = info.key;
      dialog.dataset.lang = lang;
      dialog.dataset.tomorrow = String(info.tomorrow);
      const copy = dailyClosedCopy(info);
      dialog.innerHTML = `
        <div class="dcn-badge">${esc(copy.badge)}</div>
        <div class="dcn-icon" aria-hidden="true">!</div>
        <h2 id="dcn-title">${esc(copy.title)}</h2>
        <div class="dcn-time">${esc(info.close + copy.hourSuffix)}</div>
        <p class="dcn-intro">${esc(copy.intro)}</p>
        <div class="dcn-warning" id="dcn-warning">${esc(copy.warning)}</div>
        <p class="dcn-reopen">${esc(copy.reopenText)}</p>
        <p class="dcn-refund">${esc(copy.refund)}</p>
        <button type="button" class="dcn-ack" autofocus data-action="daily-notice-ack">${esc(copy.confirm)}</button>
        <button type="button" class="dcn-paid" data-action="daily-notice-paid">${esc(copy.paid)}</button>`;
    }
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
  }

  function closedMsg() {
    const T = t(), gate = orderGate();
    const scheduled = dailyClosedWindow();
    if (scheduled) {
      const copy = dailyClosedCopy(scheduled);
      return copy.warning + ' ' + copy.reopenText + ' ' + copy.refund;
    }
    if (gate === 'closed-day') {
      if (S.screen === 'checkout' && S.pay === 'qr') return T.afterHoursClosedWithSlip;
      return T.todayClosedDesc;
    }
    if (gate === 'hours') {
      if (S.screen === 'checkout' && S.pay === 'qr') return T.afterHoursClosedWithSlip;
      return T.closedOrderBlocked(orderHoursLabel());
    }
    if (S.screen === 'checkout' && S.pay === 'qr') {
      if (gate === 'grace') {
        return T.pausedGrace(new Date(S.intake.graceEndsAt).toLocaleTimeString('en-GB', {
          hour: '2-digit', minute: '2-digit', timeZone: (C.orderHours && C.orderHours.timeZone) || 'Asia/Bangkok'
        }));
      }
      if (S.slip) return T.afterHoursClosedWithSlip;
    }
    return T.pausedOrderBlocked;
  }
  function closedBtnLabel() {
    const gate = orderGate();
    if (gate === 'closed-day') return t().todayClosedTitle;
    if (gate === 'hours') return t().closedPlaceBtn(orderHoursLabel());
    return t().pausedPlaceBtn;
  }

  // เมนูแสดงทันทีจาก snapshot ฝังไฟล์ แล้วข้อมูลสด/cache จะเข้ามาแทนเมื่อโหลดเสร็จ
  const instantMenu = (() => {
    try {
      return (Array.isArray(window.MENU_FALLBACK) && window.MENU_FALLBACK.length && Menu.prepare)
        ? Menu.prepare(window.MENU_FALLBACK) : [];
    } catch (e) { return []; }
  })();

  const S = {
    menu: instantMenu, menuState: instantMenu.length ? 'ok' : 'loading',
    lang: initialLang, cat: 'ALL', q: '',
    skin: initialSkin, accent: initialAccent, skinOpen: false,
    cart: store.get('sessionStorage', CART_KEY, {}),
    dish: null, dq: 1, dnotes: [], dtext: '', dmods: {}, derr: '',
    screen: 'menu',
    room: qrRoom || store.get('localStorage', ROOM_KEY, ''),
    name: store.get('localStorage', GUEST_KEY, ''),
    phone: store.get('localStorage', PHONE_KEY, ''),
    pay: 'qr', slip: null, slipInfo: null, slipChecking: false, err: '', sending: false, pendingOrderId: null,
    rc: null, afterHoursReport: null,
    history: savedHistory.length ? savedHistory : (savedLast ? [savedLast] : []),
    bestsellers: store.get('localStorage', LOCAL_SALES_KEY, {}),
    remote: {}, staged: store.get('localStorage', STAGED_KEY, {}), failed: {},
    dev: store.get('sessionStorage', DEV_FLAG, false) === true, devLogin: false,
    saving: false, saveDone: 0, saveTotal: 0, crop: null, cz: 1,
    shopOpen: false, ordersOpen: false, qrRetry: 0, historicalOrder: null, addMenu: null,
    intake: null, todayClosed: false, afterHoursGraceMin: 0,
    unavailableIds: new Set(), unavailableLoaded: false,
    gate: isOrderHoursOpen() ? 'open' : 'hours'
  };
  const layout = ['grid', 'list', 'editorial'].includes(params.get('layout')) ? params.get('layout') : 'grid';
  document.documentElement.dataset.layout = layout;

  function applySkin() {
    document.documentElement.dataset.theme = S.skin;
    const metaTheme = $('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', SKIN_BG[S.skin] || '#141312');
    const rootStyle = document.documentElement.style;
    if (S.accent) {
      rootStyle.setProperty('--a-accent', S.accent);
      rootStyle.setProperty('--a-price', S.accent);
      rootStyle.setProperty('--a-btn-bd', S.accent);
      rootStyle.setProperty('--a-on-bd', S.accent);
      rootStyle.setProperty('--a-kick', S.accent);
      rootStyle.setProperty('--a-bar-accent', S.accent);
    } else {
      ['--a-accent', '--a-price', '--a-btn-bd', '--a-on-bd', '--a-kick', '--a-bar-accent'].forEach(p => rootStyle.removeProperty(p));
    }
  }
  applySkin();

  const t = () => I18N[S.lang];
  const byId = () => { if (byId._m !== S.menu) { byId._m = S.menu; byId._v = {}; S.menu.forEach(i => { byId._v[i.id] = i; }); } return byId._v; };

  function modifierExtras(item, modsObj) {
    if (!item || !modsObj || !Menu.modifiersFor) return { extraPrice: 0, labels: [], labelsEn: [] };
    const groups = Menu.modifiersFor(item);
    let extraPrice = 0;
    const labels = [], labelsEn = [];
    groups.forEach(g => {
      const sel = modsObj[g.id];
      const ids = Array.isArray(sel) ? sel : (sel ? [sel] : []);
      ids.forEach(oid => {
        const opt = g.options.find(o => o.id === oid);
        if (!opt) return;
        extraPrice += Number(opt.price || 0);
        const loc = opt[S.lang] || opt.en || opt.th;
        labels.push(opt.price > 0 ? `${loc} (+${baht(opt.price)})` : loc);
        labelsEn.push(opt.en || opt.th);
      });
    });
    return { extraPrice, labels, labelsEn };
  }

  function unitPriceOf(item, entry) {
    if (!item) return 0;
    return item.price + modifierExtras(item, entry && entry.mods).extraPrice;
  }

  const count = () => Object.values(S.cart).reduce((a, c) => a + c.qty, 0);
  // ราคาเมนูเป็นราคา ++ : คิดยอดอาหารเป็นสตางค์ แล้วบวก Service Charge 10% และ VAT 7% ผ่าน Pricing
  const subtotalSatang = () => {
    const m = byId();
    return Object.entries(S.cart).reduce((s, [id, c]) => s + (m[id] ? Pricing.toSatang(unitPriceOf(m[id], c)) * c.qty : 0), 0);
  };
  // ช่วงยกเว้นค่าบริการ (ตาม Pricing.SERVICE_CHARGE_WAIVERS) คิด Service Charge 0% แต่ยังคิด VAT 7%
  const bill = () => {
    const b = Pricing.breakdownSatang(subtotalSatang(), 0, Pricing.serviceChargePercentAt(new Date()));
    return {
      subtotal: Pricing.fromSatang(b.subtotal),
      serviceCharge: Pricing.fromSatang(b.serviceCharge),
      serviceChargePercent: b.serviceChargePercent,
      vat: Pricing.fromSatang(b.vat),
      total: Pricing.fromSatang(b.total)
    };
  };
  const total = () => bill().total;
  // ส่วนต่างที่ลูกค้าประหยัดจากโปรฟรีค่าบริการ = ยอดรวมแบบมี SC 10% − ยอดรวมช่วงยกเว้น (SC + VAT ของ SC)
  const scSavingsSatang = sub => Pricing.breakdownSatang(sub, 0, Pricing.SERVICE_CHARGE_PERCENT).total - Pricing.breakdownSatang(sub, 0, 0).total;
  const promoSavedHtml = (subtotalBaht, T) => {
    const save = scSavingsSatang(Pricing.toSatang(subtotalBaht));
    return save > 0 ? `<p class="promo-save">${esc(T.promoSaved(fixed(Pricing.fromSatang(save))))}</p>` : '';
  };
  const priceNoteText = T => {
    const waiver = Pricing.serviceChargeWaiverAt(new Date());
    return waiver ? T.priceNoteWaived(waiver.until) : T.priceNote;
  };
  // แถวแยกค่าอาหาร / Service Charge / VAT / ยอดรวม (ใช้ทั้งหน้าชำระเงินและใบเสร็จ)
  const billRowsHtml = (b, T, totalLabel) => `
    <div class="bill-rows">
      <div class="kv bill-row"><span>${esc(T.subtotalL)}</span><span class="num">${fixed(b.subtotal)}</span></div>
      <div class="kv bill-row"><span>${esc(b.serviceChargePercent === 0 ? T.serviceChargeWaivedL : T.serviceChargeL)}</span><span class="num">${fixed(b.serviceCharge)}</span></div>
      <div class="kv bill-row"><span>${esc(T.vatL)}</span><span class="num">${fixed(b.vat)}</span></div>
    </div>
    <div class="total-row"><span>${esc(totalLabel || T.total)}</span><span class="price num">${fixed(b.total)} THB</span></div>`;
  const saveCart = () => store.set('sessionStorage', CART_KEY, S.cart);

  function saveOrderHistory(orderObj) {
    const serialized = { ...orderObj, time: orderObj.time instanceof Date ? orderObj.time.toISOString() : orderObj.time };
    store.set('localStorage', LAST_KEY, serialized);
    const next = [orderObj, ...S.history.filter(o => o.orderId !== orderObj.orderId)].slice(0, 10);
    S.history = next;
    store.set('localStorage', HISTORY_KEY, next.map(o => ({ ...o, time: o.time instanceof Date ? o.time.toISOString() : o.time })));
  }

  function names(i) {
    const L = S.lang, th = i.name_th || i.name, en = i.name_en || '', zh = i.name_zh || '';
    const title = L === 'th' ? th : L === 'en' ? (en || th) : (zh || en || th);
    const alts = [th, en, zh].filter((x, k, a) => x && x !== title && a.indexOf(x) === k);
    return { title, alts, sub: alts[0] || '' };
  }
  const imgOf = i => S.remote[i.id] || S.staged[i.id] || i.image || '';
  const hasImg = i => !!imgOf(i) && !S.failed[i.id];

  function media(i, cls) {
    if (!hasImg(i)) return `<span class="ph ${cls}">${esc(i.id)}</span>`;
    const rot = Menu.rotateCW(i) ? ' rot' : '';
    return `<span class="media ${cls}"><img src="${esc(imgOf(i))}" alt="" loading="lazy" decoding="async" class="${rot}" data-img-id="${esc(i.id)}"></span>`;
  }

  function syncBodyLock() {
    document.body.classList.toggle('lock', !!S.dish || S.devLogin || !!S.crop || !!S.historicalOrder || !!S.addMenu || S.shopOpen || S.ordersOpen);
  }

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
  }

  function syncOrderGate() {
    const gate = orderGate();
    const changed = S.gate !== gate;
    S.gate = gate;
    // ไม่พาแขกออกจากหน้าชำระเงินหากอยู่ช่องทาง Thai QR เพราะแขกอาจโอนเงินไปแล้วและต้องแนบสลิปแจ้งร้าน
    if ((gate === 'hours' || gate === 'closed-day') && S.screen === 'checkout' && S.pay !== 'qr') { go('menu', 'replace'); return; }
    if (changed) { picksKey = ''; render(); }
    else { renderKitchenBanner(); renderDailyClosedNotice(); }
  }

  function renderKitchenBanner() {
    const el = $('#kitchen-banner');
    const promo = $('#closed-promo');
    if (!el) return;
    const T = t(), hrs = orderHoursLabel(), isOpen = canOrder();
    const isDayClosed = S.gate === 'closed-day';
    const isHoursClosed = S.gate === 'hours';
    const paused = !isOpen && !isHoursClosed && !isDayClosed;
    el.hidden = false;
    el.className = 'kitchen-banner ' + (isOpen ? 'open' : 'closed');
    const bannerText = isOpen
      ? T.kitchenOpen(hrs, C.etaMinutes || '20–30')
      : (isDayClosed ? T.todayClosedBanner(hrs) : (paused ? T.kitchenPaused : T.kitchenClosed(hrs)));
    el.innerHTML = `<span class="kb-dot"></span><span>${esc(bannerText)}</span>`;

    if (promo) {
      promo.hidden = isOpen;
      if (!isOpen) {
        const siteUrl = C.promoWebsiteUrl || 'https://www.manabkk.com';
        const siteLbl = C.promoWebsiteLabel || 'www.manabkk.com';
        const badgeText = isDayClosed ? T.closedPromoKicker : (paused ? T.pausedKicker : T.closedPromoKicker);
        const titleText = isDayClosed ? T.todayClosedTitle : (paused ? T.pausedTitle : T.closedPromoTitle(hrs));
        const scheduled = dailyClosedWindow();
        const descText = scheduled ? closedMsg() : (isDayClosed ? T.todayClosedDesc : (paused ? T.pausedDesc : T.closedPromoDesc));
        promo.innerHTML = `
          <div class="cp-badge">${esc(badgeText)}</div>
          <h2 class="cp-title">${esc(titleText)}</h2>
          <p class="cp-desc">${esc(descText)}</p>
          <a href="${esc(siteUrl)}" target="_blank" rel="noopener" class="cp-domain">${esc(siteLbl)}</a>
          <div class="cp-actions">
            <a href="${esc(siteUrl)}" target="_blank" rel="noopener" class="btn primary grow">${esc(T.closedPromoBtn(siteLbl))} →</a>
            <a href="tel:${esc(C.storePhone || '0958577819')}" class="btn outline">${esc('📞 ' + (C.storePhoneDisplay || C.storePhone))}</a>
            <button type="button" class="btn outline block" data-action="open-after-hours-slip">🧾 ${esc(T.afterHoursReportPrompt)}</button>
          </div>`;
      }
    }
  }

  // ===== แบนเนอร์โปรโมชั่น ฟรี Service Charge (กระตุ้นยอดขายช่วงยกเว้นค่าบริการ) =====
  function promoBannerHtml(T, waiver) {
    return `
      <div class="pb-top"><span class="pb-kicker">${esc(T.promoKicker)}</span><span class="pb-period">${esc(T.promoPeriod(waiver.until))}</span></div>
      <div class="pb-main"><span class="pb-emoji" aria-hidden="true">🎉</span>
        <h2 class="pb-title">${esc(T.promoTitle)} <span>${esc(T.promoTitleSub)}</span></h2></div>
      <p class="pb-desc">${esc(T.promoDesc)}</p>`;
  }
  const promoStripHtml = (T, waiver) => waiver
    ? `<div class="promo-strip" role="note">🎉 <strong>${esc(T.promoPill(waiver.until))}</strong></div>` : '';

  function renderHeader() {
    const T = t();
    document.documentElement.lang = S.lang === 'zh' ? 'zh-Hans' : S.lang;
    document.title = 'MANA · ' + T.title;
    $('#hdr-title').textContent = T.title;
    // หัวเมนูแสดงเพียงว่าเข้ามาจาก QR ในห้องพัก (หมายเลขห้องยังกรอกให้อัตโนมัติในหน้ายืนยันออร์เดอร์)
    $('#hdr-room').textContent = qrRoom ? T.viaQr : '';
    $('#hdr-room').hidden = !qrRoom;
    const promoBox = $('#hdr-promo'), waiver = Pricing.serviceChargeWaiverAt(new Date());
    const priceNote = $('#hdr-price-note');
    // ช่วงโปรแถบโปรบอกเรื่องค่าบริการแล้ว หัวเมนูจึงแจ้งเฉพาะ VAT
    if (priceNote) priceNote.textContent = waiver ? T.priceNoteVatOnly : priceNoteText(T);
    if (promoBox) {
      promoBox.hidden = !waiver;
      promoBox.innerHTML = waiver ? promoBannerHtml(T, waiver) : '';
    }
    $('#q').placeholder = T.search;
    $('#q').setAttribute('aria-label', T.search);
    renderKitchenBanner();

    const ordersBtn = $('#orders-btn');
    if (ordersBtn) {
      ordersBtn.hidden = !SHOW_ORDER_HISTORY || !S.history.length;
      if ($('#orders-btn-label')) $('#orders-btn-label').textContent = T.myOrders + (S.history.length ? ` (${S.history.length})` : '');
    }

    if ($('#skin-btn-label')) $('#skin-btn-label').textContent = T.skinBtn || 'Skin';
    if ($('#shop-info-btn-label')) $('#shop-info-btn-label').textContent = T.shopInfoBtn || 'Shop Info';
    if ($('#shop-modal-title')) $('#shop-modal-title').textContent = C.hotelName || T.shopInfoTitle;
    if ($('#shop-phone-title')) $('#shop-phone-title').textContent = T.shopPhoneLbl;
    if ($('#shop-phone-link')) $('#shop-phone-link').href = 'tel:' + (C.storePhone || '0958577819');
    if ($('#shop-phone-num')) $('#shop-phone-num').textContent = C.storePhoneDisplay || C.storePhone;
    if ($('#shop-call-badge')) $('#shop-call-badge').textContent = '📞 ' + (T.shopCallNow || 'Call');
    if ($('#shop-address-title')) $('#shop-address-title').textContent = T.shopAddressLbl;
    if ($('#shop-address-text')) {
      $('#shop-address-text').textContent = S.lang === 'th' ? C.storeAddressTh : (S.lang === 'zh' && C.storeAddressZh ? C.storeAddressZh : C.storeAddressEn);
    }
    if ($('#shop-map-link')) $('#shop-map-link').href = C.googleMapsUrl || 'https://maps.google.com/?q=Mana+Ratchayothin';
    if ($('#shop-map-label')) $('#shop-map-label').textContent = T.shopMapLbl;
    if ($('#shop-close-btn')) $('#shop-close-btn').textContent = T.close;
    if ($('#orders-modal-title')) $('#orders-modal-title').textContent = T.recentOrders;
    if ($('#orders-close-btn')) $('#orders-close-btn').textContent = T.close;

    if ($('#skin-toggle-btn')) $('#skin-toggle-btn').classList.toggle('on', S.skinOpen);
    if ($('#skin-panel')) {
      $('#skin-panel').hidden = !S.skinOpen;
      if ($('#skin-preset-lbl')) $('#skin-preset-lbl').textContent = T.skinPresetLbl;
      if ($('#skin-color-lbl')) $('#skin-color-lbl').textContent = T.skinColorLbl;
      if ($('#skin-custom-lbl')) $('#skin-custom-lbl').textContent = T.skinCustom;
      if ($('#skin-reset-btn')) $('#skin-reset-btn').textContent = T.skinReset;
      document.querySelectorAll('.skin-chip').forEach(b => b.classList.toggle('on', b.dataset.skin === S.skin));
      document.querySelectorAll('.color-dot').forEach(b => b.classList.toggle('on', b.dataset.color === S.accent));
    }

    document.querySelectorAll('[data-lang-switch]').forEach(box => {
      box.innerHTML = [['th', 'TH'], ['en', 'EN'], ['zh', '中文']].map(([k, label]) =>
        `<button type="button" data-action="lang" data-v="${k}" aria-pressed="${S.lang === k}" class="${S.lang === k ? 'on' : ''}">${label}</button>`).join('');
    });
  }

  function renderOrdersModal() {
    const modal = $('#orders-modal');
    if (!modal) return;
    if (!SHOW_ORDER_HISTORY) S.ordersOpen = false;
    modal.hidden = !S.ordersOpen;
    syncBodyLock();
    if (!S.ordersOpen) return;
    const T = t();
    const body = $('#orders-modal-body');
    if (!S.history.length) {
      body.innerHTML = `<p class="sub center" style="padding:20px 0;">${esc(T.noRecentOrders)}</p>`;
      return;
    }
    body.innerHTML = S.history.map((o, idx) => {
      const timeStr = o.time instanceof Date ? o.time.toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }) : '';
      return `<div class="order-hist-card">
        <div class="kv"><strong>${esc(o.orderId)}</strong><span class="num price">${baht(o.total)}</span></div>
        <div class="sub small">${esc(T.room)} ${esc(o.room)} · ${esc(timeStr)}</div>
        <div class="sub small hist-items">${esc(o.items.map(i => `${i.item ? names(i.item).title : i.name} ×${i.qty}`).join(', '))}</div>
        <div class="hist-actions">
          <button type="button" class="btn outline sm grow" data-action="view-history-order" data-idx="${idx}">${esc(T.viewReceipt)}</button>
          ${canOrder() ? `<button type="button" class="btn primary sm grow" data-action="reorder-history" data-idx="${idx}">${esc(T.reorder)}</button>` : ''}
        </div>
      </div>`;
    }).join('');
  }

  function filtered() {
    const q = S.q.trim().toLowerCase();
    return S.menu.filter(i => (S.cat === 'ALL' || i.desc === S.cat || (S.cat !== 'Recommend' && (i.alsoIn || []).includes(S.cat))) && (!q ||
      i.name.toLowerCase().includes(q) || (i.name_th || '').toLowerCase().includes(q) || (i.name_en || '').toLowerCase().includes(q) ||
      i.desc.toLowerCase().includes(q) || catLabel(i.desc).toLowerCase().includes(q) || i.id.toLowerCase().includes(q) || (i.name_zh || '').includes(S.q.trim())));
  }

  const catList = () => {
    const order = (window.Menu && window.Menu.ORDERED_CATEGORIES) || [
      'Recommend', 'โปรโมชัน', 'Pizza', 'Appetizer', 'Salad', 'Pasta', 'Steak',
      'ยำ', 'ทอด', 'ย่าง', 'ต้ม', 'ผัด', 'ข้าว', 'นู๊ดเดิ้ล', 'Cake & Bakery', 'น้ำ'
    ];
    const present = new Set(S.menu.map(i => i.desc));
    const orderedPresent = order.filter(c => present.has(c));
    const extras = [...present].filter(c => !order.includes(c));
    return ['ALL', ...orderedPresent, ...extras];
  };

  function catLabel(c) {
    const T = t();
    if (c === 'ALL') return T.all;
    if (T.catNames && T.catNames[c]) return T.catNames[c];
    return clean(c);
  }

  let catsKey = '';
  function renderCats() {
    const box = $('#cats');
    const list = catList(), key = S.lang + '|' + list.join('|');
    if (key !== catsKey) {
      catsKey = key;
      box.innerHTML = list.map((c, k) => `<button type="button" data-action="cat" data-k="${k}">${esc(catLabel(c))}</button>`).join('');
    }
    box.querySelectorAll('button').forEach((b, k) => { const on = list[k] === S.cat; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    updateArrows(box, '#cats-prev', '#cats-next');
  }

  function topSellerPicks() {
    const sales = S.bestsellers || {};
    const withSales = S.menu.filter(i => hasImg(i) && Number(sales[i.id]) > 0)
      .sort((a, b) => (sales[b.id] || 0) - (sales[a.id] || 0));
    const featured = Menu.selectFeaturedPicks(S.menu.filter(hasImg), 8);
    const premium = featured.filter(i => !Menu.isRec(i) && !withSales.includes(i));
    const rec = S.menu.filter(i => Menu.isRec(i) && hasImg(i) && !withSales.includes(i));
    const picks = [];
    const seen = new Set();
    [...withSales.slice(0, 3), ...premium, ...withSales.slice(3), ...rec].forEach(item => {
      if (!seen.has(item.id) && picks.length < 10) {
        seen.add(item.id);
        picks.push(item);
      }
    });
    return picks;
  }

  let picksKey = '';
  function renderPicks() {
    const sec = $('#picks');
    const show = layout !== 'editorial' && S.cat === 'ALL' && !S.q.trim() && S.menuState === 'ok';
    const picks = topSellerPicks();
    sec.hidden = !show || !picks.length;
    if (sec.hidden) return;
    const T = t();
    $('#picks-title').textContent = T.picks;
    $('#picks-by').textContent = T.byChef;
    const key = S.lang + '|' + (canOrder() ? '1' : '0') + '|' + picks.map(i => i.id + ':' + i.price + ':' + itemQty(i) + ':' + (isItemUnavailable(i) ? 'X' : 'O') + ':' + imgOf(i)).join('|');
    if (key !== picksKey) {
      picksKey = key;
      $('#picks-row').innerHTML = picks.map((i, idx) => {
        const q = itemQty(i);
        const soldOut = isItemUnavailable(i);
        const soldCount = S.bestsellers && S.bestsellers[i.id] ? Number(S.bestsellers[i.id]) : 0;
        const badge = idx < 3 ? `<span class="pick-rank">#${idx + 1}${soldCount > 0 ? ' 🔥' : ''}</span>` : '';
        const soldOutBadge = soldOut ? `<span class="soldout-badge">${esc(T.soldOut)}</span>` : '';
        const actionBtn = !canOrder() ? '' : (soldOut
          ? `<span class="pick-quick-btn locked" aria-disabled="true">🔒 ${esc(T.soldOut)}</span>`
          : (q > 0
            ? `<div class="mini-stepper" data-stop="1">
                 <button type="button" data-action="quick-dec" data-id="${esc(i.id)}" aria-label="−">−</button>
                 <span class="num">${q}</span>
                 <button type="button" data-action="quick-add" data-id="${esc(i.id)}" aria-label="+">+</button>
               </div>`
            : `<button type="button" class="pick-quick-btn" data-action="quick-add" data-id="${esc(i.id)}" title="${esc(T.quickOrder)}">+ ${esc(T.quickOrder)}</button>`));
        return `<div class="pick${soldOut ? ' is-soldout' : ''}" data-action="open" data-id="${esc(i.id)}" role="button" tabindex="0">
          <div class="pick-media-wrap">${media(i, 'pick-img')}${badge}${soldOutBadge}</div>
          <span class="pick-title">${esc(names(i).title)}</span>
          <div class="pick-foot">
            <span class="price">${baht(i.price)}</span>
            ${actionBtn}
          </div>
        </div>`;
      }).join('');
    }
    updateArrows($('#picks-row'), '#picks-prev', '#picks-next');
  }

  function itemQty(i) { const c = S.cart[i.id]; return c ? c.qty : 0; }
  function addControl(i, cls) {
    if (!canOrder()) return '';
    if (isItemUnavailable(i)) {
      return `<span class="add ${cls} locked" title="${esc(t().soldOutBtn)}" aria-disabled="true">🔒</span>`;
    }
    const q = itemQty(i);
    if (q > 0 && cls === '') {
      return `<span class="mini-stepper" data-stop="1">
        <span role="button" tabindex="0" class="ms-btn" data-action="quick-dec" data-id="${esc(i.id)}" aria-label="−">−</span>
        <span class="num ms-qty">${q}</span>
        <span role="button" tabindex="0" class="ms-btn" data-action="quick-add" data-id="${esc(i.id)}" aria-label="+">+</span>
      </span>`;
    }
    return `<span class="add ${cls} ${q ? 'on' : ''}" data-action="quick-add" data-id="${esc(i.id)}" title="${esc(t().add)}" aria-hidden="true">${q ? '×' + q : '+'}</span>`;
  }
  const devBadge = () => S.dev ? `<span class="dev-badge">${ICON.camera}${esc(t().editImg)}</span>` : '';
  const itemLabel = i => { const q = itemQty(i); return names(i).title + ', ' + baht(i.price) + (isItemUnavailable(i) ? ', ' + t().soldOut : '') + (q ? ' ×' + q : ''); };

  function skeletonHtml() {
    return `<div class="grid">${Array.from({ length: 8 }).map(() => `
      <div class="card skel-card" aria-hidden="true">
        <div class="skel skel-img"></div>
        <div class="card-body">
          <div class="skel skel-line w80"></div>
          <div class="skel skel-line w50"></div>
          <div class="card-foot"><div class="skel skel-line w30"></div><div class="skel skel-dot"></div></div>
        </div>
      </div>`).join('')}</div>`;
  }

  function renderItems() {
    const box = $('#items'), T = t();
    if (S.menuState === 'loading') { box.innerHTML = skeletonHtml(); return; }
    if (S.menuState === 'error') { box.innerHTML = `<p class="state err">${esc(T.loadFail)}</p>`; return; }
    const list = filtered();
    if (!list.length) { box.innerHTML = `<p class="state">${esc(T.empty)}</p>`; return; }

    if (layout === 'grid') {
      box.innerHTML = `<div class="grid">${list.map(i => { const n = names(i), soldOut = isItemUnavailable(i); return `
        <button type="button" class="card${soldOut ? ' is-soldout' : ''}" data-action="open" data-id="${esc(i.id)}" aria-label="${esc(itemLabel(i))}">
          <span class="card-media">${media(i, 'card-img')}${soldOut ? `<span class="soldout-badge">${esc(T.soldOut)}</span>` : ''}${devBadge()}</span>
          <span class="card-body"><span class="card-title">${esc(n.title)}</span><span class="sub">${esc(n.sub)}</span>
          <span class="card-foot"><span class="price">${baht(i.price)}</span>${addControl(i, '')}</span></span>
        </button>`; }).join('')}</div>`;
    } else if (layout === 'list') {
      box.innerHTML = `<div class="list">${list.map(i => { const n = names(i), soldOut = isItemUnavailable(i); return `
        <button type="button" class="row${soldOut ? ' is-soldout' : ''}" data-action="open" data-id="${esc(i.id)}" aria-label="${esc(itemLabel(i))}">
          <span class="row-text"><span class="kicker">${esc(catLabel(i.desc))}</span><span class="row-title">${esc(n.title)}${soldOut ? `<span class="soldout-badge inline">${esc(T.soldOut)}</span>` : ''}</span>
          <span class="sub">${esc(n.sub)}</span><span class="price">${baht(i.price)}</span></span>
          <span class="row-media">${media(i, 'row-img')}${addControl(i, 'float')}${devBadge()}</span>
        </button>`; }).join('')}</div>`;
    } else {
      const all = catList(), groups = [], gm = {};
      list.forEach(i => { if (!gm[i.desc]) { gm[i.desc] = []; groups.push(i.desc); } gm[i.desc].push(i); });
      const qn = i => itemQty(i) ? ' · ×' + itemQty(i) : '';
      box.innerHTML = groups.map(g => {
        const items = gm[g], hero = items.find(hasImg);
        const rows = items.filter(i => i !== hero).map(i => { const n = names(i), soldOut = isItemUnavailable(i); return `
          <button type="button" class="ed-row${soldOut ? ' is-soldout' : ''}" data-action="open" data-id="${esc(i.id)}" aria-label="${esc(itemLabel(i))}">
            <span class="leader"><span>${esc(n.title)}${soldOut ? `<span class="soldout-badge inline">${esc(T.soldOut)}</span>` : ''}</span><span class="dots"></span><span class="price">${baht(i.price)}</span></span>
            <span class="sub it">${esc(n.sub)}${qn(i)}</span></button>`; }).join('');
        const heroHtml = hero ? (() => { const n = names(hero), soldOut = isItemUnavailable(hero); return `
          <button type="button" class="ed-hero${soldOut ? ' is-soldout' : ''}" data-action="open" data-id="${esc(hero.id)}" aria-label="${esc(itemLabel(hero))}">
            ${media(hero, 'hero-img')}${soldOut ? `<span class="soldout-badge">${esc(T.soldOut)}</span>` : ''}${devBadge()}
            <span class="leader"><span class="hero-title">${esc(n.title)}</span><span class="dots"></span><span class="price">${baht(hero.price)}</span></span>
            <span class="sub it">${esc(n.sub)}${qn(hero)}</span></button>`; })() : '';
        return `<section class="ed-group"><h2 class="ed-head"><span class="ed-num">${String(all.indexOf(g)).padStart(2, '0')}</span>
          <span class="ed-name">${esc(catLabel(g))}</span><span class="ed-count">${items.length}</span></h2>${heroHtml}${rows}</section>`;
      }).join('');
    }
  }

  function renderBar() {
    const n = count(), bar = $('#cartbar');
    const allowBar = ['open', 'grace'].includes(orderGate()) || !!S.slip;
    bar.hidden = !(S.screen === 'menu' && n > 0 && allowBar);
    if (bar.hidden) return;
    $('#bar-count').textContent = t().item(n);
    $('#bar-total').textContent = baht(total());
    $('#bar-total').title = priceNoteText(t());
    $('#bar-go').textContent = t().review;
  }

  function renderDish() {
    const wrap = $('#dish'), i = S.dish ? byId()[S.dish] : null;
    wrap.hidden = !i;
    syncBodyLock();
    if (!i) return;
    const T = t(), n = names(i), inCart = !!S.cart[i.id], soldOut = isItemUnavailable(i);
    const modGroups = Menu.modifiersFor ? Menu.modifiersFor(i) : [];
    const modInfo = modifierExtras(i, S.dmods);
    const unit = i.price + modInfo.extraPrice;
    const cta = S.dq === 0 ? T.remove : inCart ? T.update : T.add;
    const orderable = canOrder() && !soldOut;

    const modsHtml = modGroups.map(g => {
      const sel = S.dmods[g.id];
      const chosen = Array.isArray(sel) ? sel : (sel ? [sel] : []);
      const gLabel = g.label[S.lang] || g.label.en || g.label.th;
      return `<div class="mod-group">
        <div class="mod-head">
          <span class="kicker">${esc(gLabel)}</span>
          <span class="mod-tag ${g.required ? 'req' : ''}">${esc(g.required ? T.requiredTag : T.optionalTag)}</span>
        </div>
        <div class="chips">${g.options.map(o => {
          const on = chosen.includes(o.id);
          const lbl = o[S.lang] || o.en || o.th;
          const pTxt = o.price > 0 ? ` +${baht(o.price)}` : '';
          return `<button type="button" class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-action="dish-mod" data-g="${esc(g.id)}" data-o="${esc(o.id)}" data-t="${esc(g.type)}">${esc(lbl)}${pTxt ? `<span class="mod-p num">${esc(pTxt)}</span>` : ''}</button>`;
        }).join('')}</div>
      </div>`;
    }).join('');

    $('#dish-body').innerHTML = `
      <div class="dish-media${soldOut ? ' is-soldout' : ''}">${hasImg(i) ? media(i, 'dish-img') : `<span class="ph dish-img">${esc(i.id)} · ${esc(T.photoSoon)}</span>`}
        ${soldOut ? `<span class="soldout-badge">🔒 ${esc(T.soldOut)}</span>` : ''}
        <button type="button" class="icon-btn dish-close" data-action="dish-close" aria-label="${esc(T.close)}">${ICON.close}</button></div>
      <div class="dish-info"><div class="kicker">${esc(catLabel(i.desc))}</div>
        <h2 class="dish-title" id="dish-title">${esc(n.title)}</h2>
        ${n.alts.map(a => `<div class="sub it">${esc(a)}</div>`).join('')}
        <div class="price big">${baht(unit)}</div></div>
      ${orderable && modsHtml ? `<hr class="rule"><div class="dish-mods">${modsHtml}</div>` : ''}
      ${orderable ? `<hr class="rule">
      <div class="dish-notes"><div class="kicker">${esc(T.notes)}</div>
        <div class="chips">${T.quick.map((q, k) => `<button type="button" class="chip ${S.dnotes.includes(k) ? 'on' : ''}" aria-pressed="${S.dnotes.includes(k)}" data-action="dish-note" data-k="${k}">${esc(q)}</button>`).join('')}</div>
        <textarea id="dish-text" rows="2" maxlength="200" placeholder="${esc(T.notesPh)}" aria-label="${esc(T.notes)}">${esc(S.dtext)}</textarea>
        ${S.derr ? `<p class="err-text" role="alert">${esc(S.derr)}</p>` : ''}
      </div>` : ''}`;

    $('#dish-foot').innerHTML = orderable ? `
      <div class="stepper big" role="group"><button type="button" data-action="dish-dec" aria-label="−">${ICON.minus}</button>
        <span aria-live="polite">${S.dq}</span><button type="button" data-action="dish-inc" aria-label="+">${ICON.plus}</button></div>
      <button type="button" class="btn primary grow" data-action="dish-commit"><span>${esc(cta)}</span>${S.dq ? `<span class="num">· ${baht(unit * S.dq)}</span>` : ''}</button>` : (soldOut && inCart ? `
      <button type="button" class="btn outline block" data-action="line-dec" data-id="${esc(i.id)}">${esc(T.remove)}</button>` : `
      <button type="button" class="btn primary block" disabled>${esc(soldOut ? '🔒 ' + T.soldOutBtn : closedBtnLabel())}</button>`);
  }

  let qrCache = { amt: null, node: null };
  let qrTimer = null;
  function qrNode(amt) {
    if (qrCache.amt === amt && qrCache.node) return qrCache.node;
    if (typeof QRCode === 'undefined') return null;
    const el = document.createElement('div');
    el.className = 'qr-code';
    new QRCode(el, { text: PromptPay.payload(C.merchantQr, amt), width: 392, height: 392, correctLevel: QRCode.CorrectLevel.M });
    qrCache = { amt, node: el };
    return el;
  }

  function mountQrIntoSlot(tot) {
    clearTimeout(qrTimer);
    const slot = $('#qr-slot');
    if (!slot) return;
    if (!canOrder()) { slot.innerHTML = ''; syncOrderGate(); return; }
    const node = qrNode(tot);
    if (node) {
      S.qrRetry = 0;
      slot.innerHTML = '';
      slot.appendChild(node);
      return;
    }
    if (S.qrRetry < 12) {
      S.qrRetry++;
      slot.innerHTML = `<div class="sub small qr-wait">${esc(t().loading)}</div>`;
      qrTimer = setTimeout(() => {
        if (S.screen === 'checkout' && S.pay === 'qr') mountQrIntoSlot(total());
      }, 500);
    } else {
      slot.innerHTML = `<div class="qr-fallback"><p class="sub small">${esc(t().qrLoadFail)}</p><button type="button" class="btn outline sm" data-action="retry-qr">${esc(t().retryQr)}</button></div>`;
    }
  }

  function upsellSuggestions() {
    const m = byId();
    const cartIds = Object.keys(S.cart).filter(id => m[id]);
    const hasBar = cartIds.some(id => Menu.stationOf(m[id]) === 'BAR');
    if (hasBar) return [];
    const sales = S.bestsellers || {};
    return S.menu
      .filter(i => Menu.stationOf(i) === 'BAR' && hasImg(i) && !S.cart[i.id] && !isItemUnavailable(i))
      .sort((a, b) => (sales[b.id] || 0) - (sales[a.id] || 0))
      .slice(0, 4);
  }

  function renderCheckout() {
    const box = $('#checkout');
    box.hidden = S.screen !== 'checkout';
    if (box.hidden) { clearTimeout(qrTimer); return; }
    const T = t(), m = byId(), b = bill(), tot = b.total, itemCount = count();
    const soldOutIds = Object.keys(S.cart).filter(id => m[id] && isItemUnavailable(m[id]));
    const lineDetail = (item, c) => {
      const mod = modifierExtras(item, c.mods);
      return [...mod.labels, ...(c.notes || []).map(k => T.quick[k]), c.text].filter(Boolean).join(' · ');
    };
    const lines = Object.entries(S.cart).filter(([id]) => m[id]).map(([id, c]) => {
      const unit = unitPriceOf(m[id], c);
      const det = lineDetail(m[id], c);
      const soldOut = isItemUnavailable(m[id]);
      return `
      <div class="line"><div class="line-text"><span>${esc(names(m[id]).title)}${soldOut ? `<span class="soldout-badge inline">${esc(T.soldOut)}</span>` : ''}</span>
        ${det ? `<span class="sub it">${esc(det)}</span>` : ''}
        ${canOrder() && !soldOut ? `<button type="button" class="link" data-action="line-edit" data-id="${esc(id)}">${esc(T.editNote)}</button>` : ''}</div>
        <div class="line-right"><span class="num">${baht(unit * c.qty)}</span>
          ${canOrder() ? `<div class="stepper" role="group"><button type="button" data-action="line-dec" data-id="${esc(id)}" aria-label="−">${ICON.minus}</button>
          <span>${c.qty}</span><button type="button" data-action="line-inc" data-id="${esc(id)}" aria-label="+"${soldOut ? ' disabled' : ''}>${ICON.plus}</button></div>` : `<span class="num">×${c.qty}</span>`}</div></div>`;
    }).join('');

    const soldOutWarnHtml = soldOutIds.length ? `
      <div class="co-warn-box" role="alert">
        <span>⚠️ ${esc(T.soldOutCartWarn)}</span>
        ${canOrder() ? `<button type="button" class="btn outline sm" data-action="remove-soldout">${esc(T.removeSoldOut)}</button>` : ''}
      </div>` : '';

    const remMin = canOrder() ? minutesUntilClose() : null;
    const closingSoonHtml = (remMin != null && remMin > 0 && remMin <= 15)
      ? `<div class="co-closing-warn" role="status">⏰ ${esc(T.closingSoonWarn(remMin, C.orderHours.close))}</div>`
      : '';

    const upsells = canOrder() ? upsellSuggestions() : [];
    const upsellHtml = upsells.length ? `
      <section class="upsell-sec">
        <div class="kicker">${esc(T.upsellTitle)}</div>
        <div class="sub small">${esc(T.upsellSub)}</div>
        <div class="upsell-row">
          ${upsells.map(i => `<div class="upsell-card">
            ${media(i, 'upsell-img')}
            <div class="upsell-info">
              <div class="upsell-name">${esc(names(i).title)}</div>
              <div class="upsell-foot">
                <span class="price num">${baht(i.price)}</span>
                <button type="button" class="pick-quick-btn" data-action="quick-add" data-id="${esc(i.id)}">+ ${esc(T.quickOrder)}</button>
              </div>
            </div>
          </div>`).join('')}
        </div>
      </section>` : '';

    const payList = [
      ['qr', T.qr, T.qrSub],
      ['alipay', T.ali, T.aliSub],
      ['card', T.card, T.cardSub],
      ['store', T.store, T.storeSub],
      ['delivery', T.delivery, T.deliverySub]
    ];
    const payOpts = (canOrder() ? payList : payList.filter(([k]) => k === 'qr')).map(([k, label, sub]) => `
      <button type="button" class="pay-opt ${S.pay === k ? 'on' : ''}" role="radio" aria-checked="${S.pay === k}" data-action="pay" data-v="${k}">
        <span class="radio"><span></span></span><span class="pay-text"><span class="pay-label">${esc(label)}</span><span class="sub">${esc(sub)}</span></span></button>`).join('');

    let slipBadgeHtml = '';
    if (S.slip) {
      if (S.slipChecking) {
        slipBadgeHtml = `<div class="slip-verify-badge checking">${esc(T.slipChecking)}</div>`;
      } else if (S.slipInfo && S.slipInfo.verified) {
        slipBadgeHtml = `<div class="slip-verify-badge ok">${ICON.check}<span>${esc(T.slipQrOk(S.slipInfo.bankName, S.slipInfo.transRef.slice(-8)))}</span></div>`;
      } else if (S.slipInfo) {
        slipBadgeHtml = `<div class="slip-verify-badge warn">${esc(T.slipQrWarn)}</div>`;
      }
    }

    let payPanel = '';
    // พักรับ / ปิดเวลาทำการ / ปิดรอบแล้วต้องซ่อน PromptPay QR ทันทีไม่ให้สแกนโอนเพิ่ม เหลือเฉพาะช่องแนบสลิปสำหรับคนที่โอนไปแล้ว
    if (S.pay === 'qr') payPanel = `
      ${canOrder() ? `<div class="panel center"><div class="qr-band">THAI QR PAYMENT · PromptPay</div><div id="qr-slot" class="qr-slot"></div>
        <div>${esc(T.amount)} <span class="price big num">${fixed(tot)}</span> THB</div>
        <div class="sub small">${esc(T.acct)}</div>
        <button type="button" class="btn outline block" data-action="save-qr">${ICON.download}${esc(T.saveQr)}</button></div>`
        : `<div class="after-hours-box" role="status">🌙 ${esc(closedMsg())}</div>`}
      <div class="slip"><div class="slip-head"><span class="tag">${esc(T.afterPay)}</span>${esc(T.slip)}</div>
        <label class="slip-drop ${S.slip ? 'has' : ''}">
          ${S.slip ? `<img src="${esc(S.slip.url)}" alt="" class="slip-thumb"><span class="slip-name"><span>${esc(S.slip.name)}</span><span class="link">${esc(T.change)}</span></span><span class="ok">${ICON.check}</span>`
                   : `${ICON.upload}<span>${esc(T.tapUpload)}</span>`}
          <input type="file" id="slip-input" accept="image/*" class="sr-only"></label>
        ${slipBadgeHtml}
      </div>`;
    else if (S.pay === 'alipay') payPanel = `
      <div class="panel center">
        <div class="qr-band ali">${esc(T.aliTitle)}</div>
        <p style="margin:10px 0 6px;">${esc(T.aliMsg)}</p>
        <div>${esc(T.amount)}: <span class="price big num">${fixed(tot)}</span> THB</div>
      </div>`;
    else if (S.pay === 'card') payPanel = `
      <div class="panel center">
        <div class="qr-band card">💳 CREDIT CARD PAYMENT</div>
        <p style="margin:10px 0 6px;">${esc(T.cardMsg)}</p>
        <div>${esc(T.amount)}: <span class="price big num">${fixed(tot)}</span> THB</div>
      </div>`;
    else if (S.pay === 'delivery') payPanel = `
      <div class="panel center">
        <div class="qr-band">${esc(T.delivery)}</div>
        <p style="margin:10px 0 6px;">${esc(T.deliveryMsg)}</p>
        <div>${esc(T.amount)}: <span class="price big num">${fixed(tot)}</span> THB</div>
      </div>`;
    else payPanel = `<div class="panel center"><p>${esc(T.storeMsg)}</p><div>${esc(T.amount)}: <span class="price big num">${fixed(tot)}</span> THB</div></div>`;

    const isAfterHoursReport = canReportAfterHoursSlip();
    const unpaidBlockedBySoldOut = soldOutIds.length > 0 && !(S.pay === 'qr' && !!S.slip);
    const placeable = !unpaidBlockedBySoldOut && itemCount > 0 && (canOrder() || canSubmitPaid());
    const closedLink = `<a href="tel:${esc(C.storePhone || '0958577819')}">${esc('📞 ' + (C.storePhoneDisplay || C.storePhone))}</a>`;
    const itemsSectionHtml = itemCount > 0 ? `
        <section><div class="sec-head"><span class="kicker">${esc(T.orderItems)}</span><span class="sub">${esc(T.item(itemCount))}</span></div>
          ${soldOutWarnHtml}
          ${lines}
          ${billRowsHtml(b, T)}
          ${b.serviceChargePercent === 0 ? promoSavedHtml(b.subtotal, T) : ''}
          <p class="sub small price-note">${esc(priceNoteText(T))}</p></section>`
      : `<section><div class="kicker">${esc(T.afterHoursOptionalItems)}</div></section>`;

    const actionButtonHtml = isAfterHoursReport
      ? `<button type="button" class="btn primary block lg" data-action="send-after-hours-slip" ${S.sending ? 'disabled aria-busy="true"' : ''}>${esc(S.sending ? T.sending : '🧾 ' + T.afterHoursSendSlipBtn)}</button>`
      : `<button type="button" class="btn primary block lg" data-action="place" ${(S.sending || !placeable) ? 'disabled' : ''} ${S.sending ? 'aria-busy="true"' : ''}>${esc(S.sending ? T.sending : (unpaidBlockedBySoldOut ? '🔒 ' + T.soldOutBtn : (!placeable ? closedBtnLabel() : T.place + ' · ' + baht(tot))))}</button>`;

    box.innerHTML = `
      <header class="sub-hdr"><button type="button" class="icon-btn" data-action="go-menu" aria-label="${esc(T.back)}">${ICON.left}</button>
        <h1 class="sub-title">${esc(T.yourOrder)}</h1><div class="langs" data-lang-switch></div></header>
      <div class="co-body">
        ${closingSoonHtml}
        ${promoStripHtml(T, Pricing.serviceChargeWaiverAt(new Date()))}
        <section><div class="kicker">${esc(T.deliverTo)}</div>
          <div class="panel">
            <div class="room-row"><label class="field grow"><span class="lbl">${esc(T.roomL)}</span>
              <input id="room" class="room-input" value="${esc(S.room)}" placeholder="${esc(T.roomPh)}" autocomplete="off" maxlength="40" required></label>
              ${qrRoom && S.room === qrRoom ? `<span class="from-qr">${ICON.check}${esc(T.fromQr)}</span>` : ''}</div>
            <label class="field"><span class="lbl">${esc(T.guest)}</span>
              <input id="guest" value="${esc(S.name)}" placeholder="${esc(T.guestPh)}" autocomplete="name" maxlength="60"></label>
            <label class="field"><span class="lbl">${esc(T.phone)}</span>
              <input id="phone" type="tel" value="${esc(S.phone)}" placeholder="${esc(T.phonePh)}" autocomplete="tel" maxlength="20" required></label>
          </div></section>
        ${itemsSectionHtml}
        ${upsellHtml}
        ${canOrder() ? `<section><div class="kicker">${esc(T.payment)}</div><div class="pay-opts" role="radiogroup" aria-label="${esc(T.payment)}">${payOpts}</div></section>` : ''}
        ${payPanel}
      </div>
      <footer class="co-foot">
        <p class="err-text" role="alert" ${S.err ? '' : 'hidden'}>${esc(S.err)}</p>
        ${!canOrder() ? `<div class="co-closed-note" role="status"><span>${esc(closedMsg())}</span> ${closedLink}</div>` : ''}
        ${actionButtonHtml}
      </footer>`;
    renderHeader();
    if (S.pay === 'qr' && canOrder()) mountQrIntoSlot(tot);
  }

  function receiptData() {
    const r = S.rc, T = t();
    const itemNoteLocal = i => {
      const parts = [];
      if (i.mods && i.item) parts.push(...modifierExtras(i.item, i.mods).labels);
      else if (Array.isArray(i.modLabels) && i.modLabels.length) parts.push(...i.modLabels);
      if (Array.isArray(i.notes) || i.text) {
        parts.push(...(i.notes || []).map(k => T.quick[k]), i.text || '');
      } else if (i.note && !parts.length) {
        parts.push(i.note);
      }
      return parts.filter(Boolean).join(' · ');
    };
    const itemDisplayName = i => {
      if (i.item) { const n = names(i.item); return { title: n.title, sub: n.sub }; }
      return { title: i.name || '', sub: i.en && i.en !== i.name ? i.en : '' };
    };
    const itemKitchenLabel = i => {
      const th = i.item && (i.item.name_th || i.item.name) || i.name || '';
      const en = i.item && i.item.name_en || i.en || '';
      return { th, en: en && en !== th ? en : '' };
    };

    const grouped = {};
    r.items.forEach(i => {
      const st = String(i.station || Menu.stationOf(i.item)).toUpperCase();
      if (!grouped[st]) grouped[st] = [];
      grouped[st].push(i);
    });
    const knownOrder = (Menu.STATIONS || []).map(s => s.id);
    const printerMap = {};
    (Menu.STATIONS || []).forEach(s => { printerMap[s.id] = s.printer; });
    const stationIds = [
      ...knownOrder.filter(id => grouped[id] && grouped[id].length),
      ...Object.keys(grouped).filter(id => !knownOrder.includes(id))
    ];
    const totalSlips = 1 + stationIds.length;
    const stationSlips = stationIds.map((id, idx) => {
      const list = grouped[id];
      const qtyTotal = list.reduce((s, i) => s + i.qty, 0);
      return {
        id,
        printer: printerMap[id] || id,
        title: (T.stationNames && T.stationNames[id]) || id,
        seq: idx + 2,
        totalSlips,
        qtyTotal,
        items: list.map(i => {
          const k = itemKitchenLabel(i);
          return {
            title: k.th || itemDisplayName(i).title,
            sub: k.en,
            qty: i.qty,
            note: i.note || '',
            noteLocal: itemNoteLocal(i),
            amount: fixed(i.price * i.qty)
          };
        })
      };
    });

    const displayItems = (Array.isArray(r.editedItems) && r.editedItems.length)
      ? r.editedItems.map(it => ({
        label: String(it.name || '') + (it.quantity ? ' ×' + it.quantity : ''),
        note: '',
        station: String(it.station || 'KITCHEN').toUpperCase(),
        amount: ''
      }))
      : r.items.map(i => ({
        label: itemDisplayName(i).title + ' ×' + i.qty,
        note: itemNoteLocal(i),
        station: String(i.station || Menu.stationOf(i.item)).toUpperCase(),
        amount: fixed(i.price * i.qty)
      }));

    const stLow = String(r.liveStatus || 'Pending').toLowerCase();
    const acceptedFoot = r.pay === 'delivery' ? T.footDelivery : r.pay === 'card' ? T.footCard : r.pay === 'store' ? T.footStore : r.pay === 'alipay' ? T.footAli : (r.slipFailed ? T.footQrShowSlip : T.footQr);

    return {
      orderId: r.orderId, room: r.room, name: r.name, phone: r.phone || '',
      timeStr: new Intl.DateTimeFormat(S.lang === 'zh' ? 'zh-CN' : S.lang === 'th' ? 'th-TH' : 'en-GB', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: C.orderHours.timeZone
      }).format(r.time instanceof Date ? r.time : new Date(r.time)),
      items: displayItems,
      bill: r.subtotal == null ? null : { subtotal: r.subtotal, serviceCharge: r.serviceCharge, serviceChargePercent: r.serviceChargePercent, vat: r.vat, total: r.total },
      queueNo: r.queueNo || '',
      liveStatus: r.liveStatus || 'Pending',
      cancelReason: r.cancelReason || '',
      editVersion: Number(r.editVersion) || 0,
      editNote: r.editNote || '',
      total: fixed(r.total), totalLabel: (r.pay === 'store' || r.pay === 'card' || r.pay === 'alipay' || r.pay === 'delivery') ? T.dueLabel : T.totalLabel,
      payText: r.pay === 'delivery' ? T.payDelivery : r.pay === 'card' ? T.payCard : r.pay === 'store' ? T.payStore : r.pay === 'alipay' ? T.payAli : T.payQr,
      foot: stLow === 'pending' ? T.footPending : acceptedFoot,
      stationSlips,
      totalSlips
    };
  }

  let statusPollTimer = null;
  function stopOrderStatusPoll() {
    if (statusPollTimer) { clearInterval(statusPollTimer); statusPollTimer = null; }
  }
  async function refreshLiveOrderStatus() {
    if (S.screen !== 'receipt' || !S.rc || !S.rc.orderId || C.orderBackend === 'supabase') return;
    try {
      const url = C.appsScriptUrl + '?action=getOrderStatus&orderId=' + encodeURIComponent(S.rc.orderId) + '&_=' + Date.now();
      const res = await fetch(url, { cache: 'no-store' });
      const j = await res.json();
      if (!j || j.status !== 'success' || !j.order || !S.rc || S.rc.orderId !== j.order.orderId) return;
      const nextEditVer = Number(j.order.editVersion) || 0;
      const changed = S.rc.liveStatus !== j.order.status
        || S.rc.queueNo !== (j.order.queueNo || '')
        || S.rc.cancelReason !== (j.order.cancelReason || '')
        || (Number(S.rc.editVersion) || 0) !== nextEditVer;
      S.rc.liveStatus = j.order.status || 'Pending';
      S.rc.queueNo = j.order.queueNo || '';
      S.rc.acceptedAt = j.order.acceptedAt || '';
      S.rc.cancelReason = j.order.cancelReason || '';
      if (nextEditVer > 0) {
        S.rc.editVersion = nextEditVer;
        S.rc.editNote = String(j.order.editNote || '');
        if (Array.isArray(j.order.items) && j.order.items.length) S.rc.editedItems = j.order.items;
        const pNum = Number(String(j.order.price || '').replace(/,/g, ''));
        if (Number.isFinite(pNum) && pNum >= 0) S.rc.total = pNum;
        const subNum = Number(String(j.order.subtotal || '').replace(/,/g, ''));
        const scNum = Number(String(j.order.serviceCharge || '').replace(/,/g, ''));
        const vatNum = Number(String(j.order.vat || '').replace(/,/g, ''));
        if (Number.isFinite(subNum) && j.order.subtotal !== '') S.rc.subtotal = subNum;
        if (Number.isFinite(scNum) && j.order.serviceCharge !== '') S.rc.serviceCharge = scNum;
        if (Number.isFinite(vatNum) && j.order.vat !== '') S.rc.vat = vatNum;
      }
      if (changed) {
        saveOrderHistory(S.rc);
        renderReceipt();
      }
      const low = String(S.rc.liveStatus || '').toLowerCase();
      if (low === 'completed' || low === 'cancelled') stopOrderStatusPoll();
    } catch (e) { /* keep polling silently */ }
  }
  function syncOrderStatusPoll() {
    if (S.screen !== 'receipt' || !S.rc || !S.rc.orderId) { stopOrderStatusPoll(); return; }
    const low = String(S.rc.liveStatus || 'pending').toLowerCase();
    if (low === 'completed' || low === 'cancelled') { stopOrderStatusPoll(); return; }
    if (!statusPollTimer) {
      refreshLiveOrderStatus();
      statusPollTimer = setInterval(refreshLiveOrderStatus, 10000);
    }
  }

  function renderReceipt() {
    const box = $('#receipt');
    const showingAfterHours = S.screen === 'receipt' && !S.rc && !!S.afterHoursReport;
    box.hidden = !(S.screen === 'receipt' && (S.rc || S.afterHoursReport));
    if (box.hidden) { stopOrderStatusPoll(); return; }
    if (showingAfterHours) {
      stopOrderStatusPoll();
      const T = t(), rep = S.afterHoursReport;
      box.classList.remove('has-station-slips');
      box.innerHTML = `
        <div class="rc-top">
          <button type="button" class="icon-btn" data-action="order-more" aria-label="${esc(T.back)}">${ICON.left}</button>
          <div class="langs" data-lang-switch></div>
        </div>
        <div class="rc-hero">
          <div class="rc-check">${ICON.check}</div>
          <h1 class="rc-title">${esc(T.afterHoursSlipSentTitle)}</h1>
          <div class="sub">${esc(T.afterHoursRefNo)} <strong class="num">${esc(rep.reportId)}</strong> · ${esc(T.room)} ${esc(rep.room)}</div>
        </div>
        <div class="after-hours-box" role="status">${esc(T.afterHoursSlipSentDesc(rep.reportId))}</div>
        <div class="panel">
          <div class="kv"><span>${esc(T.afterHoursRefNo)}</span><strong class="num">${esc(rep.reportId)}</strong></div>
          <div class="kv"><span>${esc(T.roomL.replace(/\s*\*$/, ''))}</span><strong>${esc(rep.room)}</strong></div>
          ${rep.name ? `<div class="kv"><span>${esc(T.guestR)}</span><strong>${esc(rep.name)}</strong></div>` : ''}
          ${rep.phone ? `<div class="kv"><span>${esc(T.phoneR)}</span><strong class="num">${esc(rep.phone)}</strong></div>` : ''}
          ${rep.total > 0 ? `<div class="kv"><span>${esc(T.totalLabel)}</span><strong class="num">${fixed(rep.total)} THB</strong></div>` : ''}
        </div>
        <div class="rc-actions">
          <a href="tel:${esc(C.storePhone || '0958577819')}" class="btn outline grow" style="text-decoration:none">📞 ${esc(C.storePhoneDisplay || C.storePhone)}</a>
          <button type="button" class="btn primary grow" data-action="order-more">${esc(T.back)}</button>
        </div>`;
      renderHeader();
      return;
    }

    syncOrderStatusPoll();
    const T = t(), d = receiptData();
    box.classList.toggle('has-station-slips', d.stationSlips.length > 0);
    const labels = T.steps.slice();
    if (S.rc.pay === 'store' || S.rc.pay === 'card') labels[1] = T.stepStore;
    else if (S.rc.pay === 'alipay') labels[1] = T.stepEdc;
    else if (S.rc.pay === 'delivery') labels[1] = T.stepDelivery;
    const rcTime = S.rc.time instanceof Date ? S.rc.time : new Date(S.rc.time);
    const stLow = String(d.liveStatus || 'Pending').toLowerCase();
    const activeIdx = stLow === 'completed' ? 4 : stLow === 'ready' ? 3 : stLow === 'preparing' ? 2 : stLow === 'scheduled' ? 1 : 0;
    const steps = labels.map((label, k) => {
      const cls = stLow === 'cancelled' ? (k === 0 ? 'done' : '')
        : (k < activeIdx ? 'done' : k === activeIdx ? 'done current' : '');
      return `<li class="${cls}"><span class="dot"></span><span class="step-label">${esc(label)}</span>
      <span class="sub num">${k === 0 ? esc(rcTime.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })) : ''}</span></li>`;
    }).join('');

    const liveBannerHtml = stLow === 'cancelled'
      ? `<div class="panel rc-live-box cancelled">
          <div class="rc-live-title">✕ ${esc(T.statusCancelled)}</div>
          ${d.cancelReason ? `<div class="sub small">${esc(T.cancelReasonLbl)}: ${esc(d.cancelReason)}</div>` : ''}
          <a href="tel:${esc(C.storePhone || '0958577819')}" class="btn outline sm" style="margin-top:8px">📞 ${esc(C.storePhoneDisplay || C.storePhone)}</a>
        </div>`
      : (d.queueNo || stLow === 'preparing' || stLow === 'ready' || stLow === 'completed')
        ? `<div class="panel rc-live-box ok">
            <div class="rc-live-title">✓ ${esc(d.queueNo ? T.confirmedQueue(d.queueNo) : labels[activeIdx])}</div>
            ${d.queueNo ? `<div class="rc-queue-pill num">${esc(T.queueLabel)} ${esc(d.queueNo)}</div>` : ''}
            ${stLow !== 'completed' ? `<button type="button" class="btn outline sm" data-action="refresh-status">↻ ${esc(T.refreshStatus)}</button>` : ''}
          </div>`
        : `<div class="panel rc-live-box waiting">
            <div class="rc-live-title">⏳ ${esc(T.waitingConfirm)}</div>
            <button type="button" class="btn outline sm" data-action="refresh-status">↻ ${esc(T.refreshStatus)}</button>
          </div>`;

    const stationHtml = d.stationSlips.map(st => `
      <div class="panel slip-receipt print-slip station-slip" data-slip="${esc(st.id)}">
        <div class="slip-meta-bar">
          <span class="printer-tag">${esc(T.printerLabel)}: ${esc(st.printer)}</span>
          <span class="slip-seq num">${esc(T.slipSeq(st.seq, st.totalSlips))}</span>
        </div>
        <div class="rc-brand">
          <div class="rc-brand-name">MANA RATCHAYOTHIN</div>
          <div class="station-banner">${esc(st.title)}</div>
          <div class="sub small">${esc(T.stationSlip)}</div>
        </div>
        <div class="kv rc-key-row"><span>${esc(T.orderNo)}</span><span class="num rc-order-id">${esc(d.orderId)}</span></div>
        <div class="kv"><span>${esc(T.date)}</span><span>${esc(d.timeStr)}</span></div>
        <div class="kv rc-key-row"><span>${esc(T.roomL.replace(/\s*\*$/, ''))}</span><span class="rc-room-val">${esc(d.room)}</span></div>
        ${d.name ? `<div class="kv"><span>${esc(T.guestR)}</span><span><strong>${esc(d.name)}</strong></span></div>` : ''}
        ${d.phone ? `<div class="kv"><span>${esc(T.phoneR)}</span><span class="num"><strong>${esc(d.phone)}</strong></span></div>` : ''}
        <div class="rc-items station-items">
          ${st.items.map(i => `
            <div class="st-item">
              <div class="kv st-item-main">
                <span>${esc(i.title)}</span>
                <span class="st-qty num">×${i.qty}</span>
              </div>
              ${i.sub ? `<div class="sub small">${esc(i.sub)}</div>` : ''}
              ${(i.note || i.noteLocal) ? `<div class="st-note">${esc(T.noteLabel)}: ${esc(i.note && i.noteLocal && i.note !== i.noteLocal ? i.noteLocal + ' (' + i.note + ')' : (i.note || i.noteLocal))}</div>` : ''}
            </div>`).join('')}
        </div>
        <div class="kv strong"><span>${esc(st.title)}</span><span class="num">${esc(T.stationItemsCount(st.qtyTotal))}</span></div>
        <div class="slip-pay-box">
          <div class="kv"><span>${esc(T.payment)}</span><span><strong>${esc(d.payText)}</strong></span></div>
        </div>
        <div class="slip-single-action">
          <button type="button" class="btn outline sm block" data-action="print-one" data-slip="${esc(st.id)}">${ICON.print}${esc(T.printThisSlip)} (${esc(T.printerLabel)}: ${esc(st.printer)})</button>
        </div>
      </div>`).join('');

    box.innerHTML = `
      <div class="rc-top">
        <button type="button" class="icon-btn" data-action="go-menu" aria-label="${esc(T.back)}">${ICON.left}</button>
        <div class="langs" data-lang-switch></div>
      </div>
      <div class="rc-hero"><div class="rc-check">${ICON.check}</div><h1 class="rc-title">${esc(T.received)}</h1>
        <div class="sub">${esc(T.orderNo)} <strong class="num">${esc(d.orderId)}</strong> · ${esc(T.room)} ${esc(d.room)}</div></div>
      ${liveBannerHtml}
      ${d.editVersion > 0 ? `<div class="rc-edited-note">✏️ ${esc(T.orderEditedBanner(d.editVersion, d.editNote))}</div>` : ''}
      <ol class="panel steps">${steps}</ol>
      <p class="sub small center rc-step-hint">${esc(T.stepHint)}</p>
      <div class="panel slip-receipt print-slip customer-slip" data-slip="customer">
        <div class="slip-meta-bar">
          <span class="printer-tag">${esc(T.printerLabel)}: Bar</span>
          <span class="slip-seq num">${esc(T.slipSeq(1, d.totalSlips))}</span>
        </div>
        <div class="rc-brand">
          <div class="rc-brand-name">MANA RATCHAYOTHIN</div>
          <div class="sub small">${esc(T.customerSlip)}</div>
        </div>
        ${d.queueNo ? `<div class="kv rc-key-row"><span>${esc(T.queueLabel)}</span><span class="num rc-room-val">${esc(d.queueNo)}</span></div>` : ''}
        <div class="kv rc-key-row"><span>${esc(T.orderNo)}</span><span class="num rc-order-id">${esc(d.orderId)}</span></div>
        <div class="kv"><span>${esc(T.date)}</span><span>${esc(d.timeStr)}</span></div>
        <div class="kv rc-key-row"><span>${esc(T.roomL.replace(/\s*\*$/, ''))}</span><span class="rc-room-val">${esc(d.room)}</span></div>
        ${d.name ? `<div class="kv"><span>${esc(T.guestR)}</span><span><strong>${esc(d.name)}</strong></span></div>` : ''}
        ${d.phone ? `<div class="kv"><span>${esc(T.phoneR)}</span><span class="num"><strong>${esc(d.phone)}</strong></span></div>` : ''}
        <div class="rc-items">${d.items.map(i => `
          <div class="rc-item-row">
            <div class="kv rc-item-main"><span class="rc-item-name">${esc(i.label)}</span><span class="num rc-item-amt">${i.amount}</span></div>
            ${i.note ? `<div class="sub small it">${esc(T.noteLabel)}: ${esc(i.note)}</div>` : ''}
          </div>`).join('')}</div>
        ${d.bill ? billRowsHtml(d.bill, T, d.totalLabel) : `<div class="kv strong"><span>${esc(d.totalLabel)}</span><span class="num">${d.total} THB</span></div>`}
        ${d.bill && d.bill.serviceChargePercent === 0 ? promoSavedHtml(d.bill.subtotal, T) : ''}
        <div class="slip-pay-box">
          <div class="kv"><span>${esc(T.payment)}</span><span><strong>${esc(d.payText)}</strong></span></div>
        </div>
        <p class="sub small center">${esc(d.foot)}</p>
        <div class="slip-single-action">
          <button type="button" class="btn outline sm block" data-action="print-one" data-slip="customer">${ICON.print}${esc(T.printThisSlip)} (${esc(T.printerLabel)}: Bar)</button>
        </div>
      </div>
      <div class="rc-actions">
        <button type="button" class="btn outline grow" data-action="save-receipt">${ICON.download}${esc(T.saveReceipt)}</button>
        <button type="button" class="btn outline grow" data-action="print-receipt">${ICON.print}${esc(T.printSetCount ? T.printSetCount(d.totalSlips) : (T.printReceipt || 'Print'))}</button>
        <button type="button" class="btn primary grow" data-action="order-more">${esc(T.orderMore)}</button>
      </div>
      ${d.stationSlips.length ? `
      <section class="station-pack">
        <div class="station-pack-head">
          <div class="kicker">${esc(T.stationTicketsTitle)}</div>
          <div class="sub small">${esc(T.stationTicketsHint)}</div>
        </div>
        <div class="station-slips-list">${stationHtml}</div>
      </section>` : ''}`;
    renderHeader();
  }

  let printResetTimer;
  async function printReceiptSlips(target) {
    if (document.fonts) await document.fonts.ready;
    const mode = target || 'all';
    document.querySelectorAll('.print-slip.print-only-active').forEach(el => el.classList.remove('print-only-active'));
    if (mode !== 'all') {
      document.documentElement.dataset.printMode = 'single';
      document.querySelectorAll('.print-slip').forEach(el => {
        if (el.dataset.slip === mode) el.classList.add('print-only-active');
      });
    } else {
      delete document.documentElement.dataset.printMode;
    }
    clearTimeout(printResetTimer);
    const cleanup = () => {
      delete document.documentElement.dataset.printMode;
      document.querySelectorAll('.print-slip.print-only-active').forEach(el => el.classList.remove('print-only-active'));
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    printResetTimer = setTimeout(cleanup, 60000);
    window.print();
  }

  function renderDev() {
    const T = t(), bar = $('#devbar'), n = Object.keys(S.staged).length;
    bar.hidden = !S.dev;
    document.body.classList.toggle('dev', S.dev);
    if (S.dev) {
      bar.innerHTML = `<span class="dev-dot"></span><span class="dev-msg">${esc(T.devBar)}</span>
        <button type="button" class="dev-btn" data-action="dev-add-menu">${esc(T.addMenuTitle)}</button>
        <button type="button" class="dev-btn" data-action="dev-history">${esc(T.historyTitle)}</button>
        ${S.saving ? `<span class="num">${esc(T.saving.replace('{d}', S.saveDone).replace('{n}', S.saveTotal))}</span>`
          : n ? `<button type="button" class="link" data-action="dev-reset">${esc(T.devReset)}</button>
                 <button type="button" class="dev-btn" data-action="dev-save">${esc(T.saveAll.replace('{n}', n))}</button>` : ''}
        <button type="button" class="dev-btn" data-action="dev-logout">${esc(T.devLogout)}</button>`;
    }
    const login = $('#devlogin');
    if (S.devLogin && login.hidden) {
      login.hidden = false;
      $('#dev-hint').textContent = T.devHint;
      $('#dev-err').textContent = T.devErr;
      $('#dev-err').hidden = true;
      $('#dev-cancel').textContent = T.cancel;
      $('#dev-submit').textContent = T.login;
      $('#dev-u').value = ''; $('#dev-p').value = '';
      setTimeout(() => $('#dev-u').focus(), 30);
    } else if (!S.devLogin) login.hidden = true;

    const crop = $('#crop');
    crop.hidden = !S.crop;
    if (S.crop) {
      $('#crop-title').textContent = T.cropTitle;
      $('#crop-id').textContent = S.crop.id;
      $('#crop-hint').textContent = T.cropHint;
      $('#crop-cancel').textContent = T.cancel;
      $('#crop-save').textContent = T.cropSave;
      $('#crop-zoom').value = S.cz;
      drawCrop();
    }
    syncBodyLock();
  }

  function localDateTimeValue(date) {
    const pad = value => String(value).padStart(2, '0');
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
      + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }
  function historyBill() {
    const menu = byId();
    const subtotal = S.historicalOrder.items.reduce((sum, entry) => {
      const item = menu[entry.id], quantity = Number(entry.quantity);
      return item && Number.isInteger(quantity) && quantity > 0 ? sum + Pricing.toSatang(item.price) * quantity : sum;
    }, 0);
    const at = S.historicalOrder.occurredAt ? new Date(S.historicalOrder.occurredAt) : new Date();
    return Pricing.breakdown(Pricing.fromSatang(subtotal), 0, Pricing.serviceChargePercentAt(isNaN(at.getTime()) ? new Date() : at));
  }
  const historyTotal = () => historyBill().total;
  function renderHistoricalOrder() {
    const overlay = $('#history-order');
    overlay.hidden = !S.historicalOrder;
    if (!S.historicalOrder) return;

    const T = t(), history = S.historicalOrder;
    $('#history-title').textContent = T.historyTitle;
    $('#history-room-label').textContent = T.roomL;
    $('#history-name-label').textContent = T.guest;
    $('#history-phone-label').textContent = T.phone;
    $('#history-date-label').textContent = T.historyDate;
    $('#history-payment-label').textContent = T.historyPayment;
    $('#history-status-label').textContent = T.historyStatus;
    $('#history-items-label').textContent = T.historyItems;
    $('#history-add-item').textContent = T.historyAddItem;
    $('#history-total-label').textContent = T.historyTotal;
    $('#history-cancel').textContent = T.cancel;
    $('#history-submit').textContent = history.sending ? T.sending : T.historySubmit;
    $('#history-submit').disabled = history.sending;
    $('#history-room').value = history.room;
    $('#history-name').value = history.name;
    $('#history-phone').value = history.phone;
    $('#history-date').value = history.occurredAt;
    $('#history-date').max = localDateTimeValue(new Date());
    $('#history-payment').innerHTML = [
      ['qr', T.qr], ['alipay', T.ali], ['card', T.card], ['store', T.store]
    ].map(([value, label]) => `<option value="${value}" ${history.payment === value ? 'selected' : ''}>${esc(label)}</option>`).join('');
    $('#history-status').innerHTML = [
      ['Completed', T.historyCompleted], ['Pending', T.historyPending]
    ].map(([value, label]) => `<option value="${value}" ${history.status === value ? 'selected' : ''}>${esc(label)}</option>`).join('');

    const options = S.menu.map(item => {
      const label = names(item).title + ' · ' + baht(item.price);
      return `<option value="${esc(item.id)}">${esc(label)}</option>`;
    }).join('');
    $('#history-items').innerHTML = history.items.map((entry, index) => `
      <div class="history-item-row">
        <select data-history-field="id" data-index="${index}" aria-label="${esc(T.historySelectItem)}" required>
          <option value="">${esc(T.historySelectItem)}</option>
          ${options.replace(`value="${esc(entry.id)}"`, `value="${esc(entry.id)}" selected`)}
        </select>
        <input type="number" min="1" max="99" step="1" value="${esc(entry.quantity)}" data-history-field="quantity" data-index="${index}" aria-label="${esc(T.item(1))}" required>
        <button type="button" class="icon-btn" data-action="history-remove-item" data-index="${index}" aria-label="${esc(T.remove)}">×</button>
        <input class="history-note" type="text" maxlength="200" value="${esc(entry.note)}" data-history-field="note" data-index="${index}" placeholder="${esc(T.notesPh)}" aria-label="${esc(T.notes)}">
      </div>`).join('');
    $('#history-total').textContent = baht(historyTotal());
    $('#history-error').textContent = history.error || '';
    $('#history-error').hidden = !history.error;
  }

  function openHistoricalOrder() {
    if (!S.dev) return;
    S.historicalOrder = {
      room: S.room, name: S.name, phone: S.phone,
      occurredAt: localDateTimeValue(new Date()), payment: 'store', status: 'Completed',
      items: [{ id: '', quantity: 1, note: '' }], sending: false, error: ''
    };
    render();
  }

  function updateHistoricalField(element) {
    if (!S.historicalOrder) return;
    if (element.id === 'history-room') S.historicalOrder.room = element.value;
    else if (element.id === 'history-name') S.historicalOrder.name = element.value;
    else if (element.id === 'history-phone') S.historicalOrder.phone = element.value;
    else if (element.id === 'history-date') S.historicalOrder.occurredAt = element.value;
    else if (element.id === 'history-payment') S.historicalOrder.payment = element.value;
    else if (element.id === 'history-status') S.historicalOrder.status = element.value;
    else if (element.dataset.historyField) {
      const entry = S.historicalOrder.items[Number(element.dataset.index)];
      if (entry) entry[element.dataset.historyField] = element.dataset.historyField === 'quantity'
        ? Number(element.value) : element.value;
    } else return;
    $('#history-total').textContent = baht(historyTotal());
    if (S.historicalOrder.error) {
      S.historicalOrder.error = '';
      $('#history-error').hidden = true;
    }
  }

  async function submitHistoricalOrder() {
    const T = t(), history = S.historicalOrder;
    if (!history || history.sending) return;
    const menu = byId();
    const entries = history.items.map(entry => {
      const item = menu[entry.id], quantity = Number(entry.quantity);
      return item && Number.isInteger(quantity) && quantity > 0
        ? { name: item.name, price: item.price, quantity: quantity, note: entry.note.trim() }
        : null;
    });
    if (!history.room.trim() || !history.phone.trim() || !history.occurredAt
        || !history.payment || !entries.length || entries.some(entry => !entry)) {
      history.error = T.historyRequired;
      renderHistoricalOrder();
      return;
    }
    const occurredAt = new Date(history.occurredAt);
    if (isNaN(occurredAt.getTime())) {
      history.error = T.historyRequired;
      renderHistoricalOrder();
      return;
    }

    const cred = store.get('sessionStorage', DEV_CRED, {}) || {};
    const orderId = newOrderId();
    const payload = {
      action: 'historicalOrder',
      user: cred.u || '',
      pass: cred.p || '',
      roomNumber: history.room.trim(),
      name: history.name.trim(),
      phone: history.phone.trim(),
      occurredAt: occurredAt.toISOString(),
      status: history.status,
      payment: C.payBackend[history.payment],
      items: entries,
      price: historyBill().total,
      subtotal: historyBill().subtotal,
      serviceCharge: historyBill().serviceCharge,
      vat: historyBill().vat,
      orderId: orderId
    };

    history.sending = true;
    history.error = '';
    renderHistoricalOrder();
    let result;
    try {
      const response = await fetch(C.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const text = await response.text();
      try { result = JSON.parse(text); }
      catch (error) { result = { status: 'error', message: 'Unexpected response from the order system' }; }
    } catch (error) {
      console.error('Historical order send failed:', error);
      result = { status: 'error', message: error.message };
    }
    history.sending = false;
    if (result && result.status === 'success') {
      S.historicalOrder = null;
      render();
      toast(T.historySaved);
      return;
    }
    if (result && result.message === 'unauthorized') {
      logoutDev();
      S.historicalOrder = null;
      S.devLogin = true;
      render();
      toast(T.unauthorized);
      return;
    }
    history.error = T.sendFail + (result && result.message ? ' (' + result.message + ')' : '');
    renderHistoricalOrder();
  }

  // ── Dev mode: add a new sellable menu item (writes a new row in Menu Master) ──
  function addMenuCategories() {
    return (C.menuCategories || []).map(([cat, sub]) => ({ value: cat + '\u001f' + sub, cat, sub }));
  }
  function renderAddMenu() {
    const overlay = $('#add-menu');
    overlay.hidden = !S.addMenu;
    if (!S.addMenu) return;
    const T = t(), form = S.addMenu;
    $('#add-menu-title').textContent = T.addMenuTitle;
    $('#add-menu-th-label').textContent = T.addMenuNameTh;
    $('#add-menu-en-label').textContent = T.addMenuNameEn;
    $('#add-menu-zh-label').textContent = T.addMenuNameZh;
    $('#add-menu-cat-label').textContent = T.addMenuCategory;
    $('#add-menu-price-label').textContent = T.addMenuPrice;
    $('#add-menu-delivery-label').textContent = T.addMenuDelivery;
    $('#add-menu-status-label').textContent = T.addMenuStatus;
    $('#add-menu-cancel').textContent = T.cancel;
    $('#add-menu-submit').textContent = form.sending ? T.sending : T.addMenuSubmit;
    $('#add-menu-submit').disabled = form.sending;
    $('#add-menu-th').value = form.th;
    $('#add-menu-en').value = form.en;
    $('#add-menu-zh').value = form.zh;
    $('#add-menu-price').value = form.price;
    $('#add-menu-delivery').value = form.delivery;
    $('#add-menu-cat').innerHTML = `<option value="">${esc(T.addMenuCategory)}</option>` + addMenuCategories()
      .map(o => `<option value="${esc(o.value)}" ${form.category === o.value ? 'selected' : ''}>${esc(o.sub + ' · ' + o.cat)}</option>`).join('');
    $('#add-menu-status').innerHTML = [[Menu.ON_SALE, T.addMenuOnSale], ['งดขายชั่วคราว', T.addMenuPaused]]
      .map(([value, label]) => `<option value="${esc(value)}" ${form.status === value ? 'selected' : ''}>${esc(label)}</option>`).join('');
    $('#add-menu-error').textContent = form.error || '';
    $('#add-menu-error').hidden = !form.error;
  }
  function openAddMenu() {
    if (!S.dev) return;
    S.addMenu = { th: '', en: '', zh: '', category: '', price: '', delivery: '', status: Menu.ON_SALE, sending: false, error: '' };
    render();
    setTimeout(() => { const el = $('#add-menu-th'); if (el) el.focus(); }, 30);
  }
  function updateAddMenuField(el) {
    const form = S.addMenu;
    if (!form) return;
    const key = { 'add-menu-th': 'th', 'add-menu-en': 'en', 'add-menu-zh': 'zh', 'add-menu-cat': 'category',
      'add-menu-price': 'price', 'add-menu-delivery': 'delivery', 'add-menu-status': 'status' }[el.id];
    if (!key) return;
    form[key] = el.value;
    if (form.error) { form.error = ''; $('#add-menu-error').hidden = true; }
  }
  // Show the new item right away (same parser as the sheet CSV) so a photo can be added at once.
  function addItemToMenu(saved) {
    if (!saved || saved.status !== Menu.ON_SALE) return;
    const cell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = ['ID,Status,Category,Subcategory,Name TH,Name EN,Name CHI,Price (THB),Image URL',
      [saved.id, saved.status, saved.category, saved.subcategory, saved.nameTh, saved.nameEn, saved.nameZh, saved.price, '']
        .map(cell).join(',')].join('\n');
    let item;
    try { item = Menu.itemsFromCsv(csv)[0]; } catch (e) { return; }
    if (!item || byId()[item.id]) return;
    item.seq = 1e6;
    let at = -1;
    S.menu.forEach((m, i) => { if (m.desc === item.desc) at = i; });
    if (at < 0) S.menu.push(item); else S.menu.splice(at + 1, 0, item);
    picksKey = '';
  }
  async function submitAddMenu() {
    const T = t(), form = S.addMenu;
    if (!form || form.sending) return;
    const pair = addMenuCategories().find(o => o.value === form.category);
    const price = Number(form.price), delivery = form.delivery === '' ? '' : Number(form.delivery);
    if (!form.th.trim() || !pair || !(price > 0) || (delivery !== '' && !(delivery >= 0))) {
      form.error = T.addMenuRequired;
      renderAddMenu();
      return;
    }
    const cred = store.get('sessionStorage', DEV_CRED, {}) || {};
    const payload = {
      action: 'addMenuItem', user: cred.u || '', pass: cred.p || '',
      nameTh: form.th.trim(), nameEn: form.en.trim(), nameZh: form.zh.trim(),
      category: pair.cat, subcategory: pair.sub, price: price, deliveryPrice: delivery, status: form.status
    };
    form.sending = true;
    form.error = '';
    renderAddMenu();
    let result;
    try {
      const response = await fetch(C.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const text = await response.text();
      try { result = JSON.parse(text); }
      catch (error) { result = { status: 'error', message: 'Unexpected response from the menu system' }; }
    } catch (error) {
      console.error('Add menu failed:', error);
      result = { status: 'error', message: error.message };
    }
    form.sending = false;
    if (result && result.status === 'success' && result.item) {
      addItemToMenu(result.item);
      S.addMenu = null;
      render();
      toast(T.addMenuSaved.replace('{id}', result.item.id));
      return;
    }
    if (result && result.message === 'unauthorized') {
      logoutDev();
      S.addMenu = null;
      S.devLogin = true;
      render();
      toast(T.unauthorized);
      return;
    }
    form.error = result && result.message === 'duplicate name' ? T.addMenuDuplicate
      : T.sendFail + (result && result.message ? ' (' + result.message + ')' : '');
    renderAddMenu();
  }

  function render() {
    renderHeader();
    const onMenu = S.screen === 'menu';
    $('#menu').hidden = !onMenu;
    if (onMenu) { renderPicks(); renderCats(); renderItems(); }
    renderBar(); renderCheckout(); renderReceipt(); renderDish(); renderOrdersModal(); renderDev(); renderHistoricalOrder(); renderAddMenu();
    renderDailyClosedNotice();
  }

  function updateArrows(el, prevSel, nextSel) {
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    $(prevSel).hidden = !(el.scrollLeft > 4);
    $(nextSel).hidden = !(el.scrollLeft < max - 4);
  }
  function wireCarousel(el, prevSel, nextSel, step) {
    el.addEventListener('scroll', () => updateArrows(el, prevSel, nextSel), { passive: true });
    el.addEventListener('wheel', e => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    }, { passive: false });
    $(prevSel).addEventListener('click', () => el.scrollBy({ left: -step(el), behavior: 'smooth' }));
    $(nextSel).addEventListener('click', () => el.scrollBy({ left: step(el), behavior: 'smooth' }));
    new ResizeObserver(() => updateArrows(el, prevSel, nextSel)).observe(el);
  }
  function centerActiveCat() {
    const el = $('#cats'), b = el.querySelector('button.on');
    if (b) el.scrollTo({ left: b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
  }

  let menuScrollY = 0;
  function go(screen, mode) {
    if (S.screen === 'menu' && screen !== 'menu') menuScrollY = window.scrollY;
    S.screen = screen;
    const hash = screen === 'menu' ? '' : '#' + screen;
    const url = location.pathname + location.search + hash;
    if (mode === 'push') history.pushState({ screen }, '', url);
    else if (mode === 'replace') history.replaceState({ screen }, '', url);
    render();
    window.scrollTo(0, screen === 'menu' ? menuScrollY : 0);
  }
  window.addEventListener('popstate', () => {
    const h = location.hash.slice(1);
    const target = h === 'checkout' && (count() || (!canOrder() && S.pay === 'qr')) && canCheckout()
      ? 'checkout'
      : h === 'receipt' && (S.rc || S.afterHoursReport) ? 'receipt' : 'menu';
    S.dish = null; S.shopOpen = false; S.ordersOpen = false;
    go(target);
  });

  function setQty(id, q) {
    if (orderGate() !== 'open' && q > 0) { syncOrderGate(); return; }
    const item = byId()[id];
    if (q > 0 && item && isItemUnavailable(item)) {
      toast(t().soldOutToast);
      return;
    }
    if (q <= 0) {
      delete S.cart[id];
      if (S.dish === id) S.dish = null;
    } else {
      S.cart[id] = { ...(S.cart[id] || { notes: [], text: '', mods: {} }), qty: q };
    }
    S.pendingOrderId = null;
    picksKey = '';
    saveCart();
    if (S.screen === 'checkout' && !count() && canOrder()) go('menu', 'replace');
    else render();
  }
  function openDish(id) {
    const c = S.cart[id];
    S.dish = id; S.dq = c ? c.qty : 1;
    S.dnotes = c ? (c.notes || []).slice() : [];
    S.dtext = c ? (c.text || '') : '';
    S.dmods = c && c.mods ? JSON.parse(JSON.stringify(c.mods)) : {};
    S.derr = '';
    render();
    setTimeout(() => { const b = $('#dish .dish-close'); if (b) b.focus({ preventScroll: true }); }, 30);
  }
  function commitDish() {
    if (orderGate() !== 'open' && S.dq > 0) { syncOrderGate(); toast(closedMsg()); return; }
    const item = byId()[S.dish];
    if (S.dq > 0 && item && isItemUnavailable(item)) {
      toast(t().soldOutToast);
      renderDish();
      return;
    }
    if (S.dq > 0 && item && Menu.modifiersFor) {
      const reqMissing = Menu.modifiersFor(item).find(g => {
        if (!g.required) return false;
        const v = S.dmods[g.id];
        return Array.isArray(v) ? !v.length : !v;
      });
      if (reqMissing) {
        const gLabel = reqMissing.label[S.lang] || reqMissing.label.en || reqMissing.label.th;
        S.derr = t().needModifier(gLabel);
        renderDish();
        return;
      }
    }
    if (S.dq <= 0) delete S.cart[S.dish];
    else S.cart[S.dish] = { qty: S.dq, notes: S.dnotes.slice(), text: S.dtext.trim(), mods: JSON.parse(JSON.stringify(S.dmods)) };
    S.dish = null; S.derr = ''; S.pendingOrderId = null;
    picksKey = '';
    saveCart();
    if (S.screen === 'checkout' && !count() && canOrder()) go('menu', 'replace');
    else render();
  }

  function compressImage(file, max = 1200, quality = 0.75) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', quality).split(',')[1]);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read the slip image')); };
      img.src = url;
    });
  }

  // Send with automatic retries. Safe because the server ignores a repeated orderId
  // (no duplicate orders); covers a busy backend and brief mobile network drops.
  async function sendOrder(payload) {
    const shared = C.orderBackend === 'supabase';
    const endpoint = shared
      ? `${String(C.supabaseUrl || '').replace(/\/+$/, '')}/functions/v1/create-inroom-order`
      : C.appsScriptUrl;
    if (!endpoint || (shared && !C.supabaseAnonKey)) {
      return { status: 'error', message: 'The shared order system is not configured' };
    }
    const body = JSON.stringify(payload), waits = shared ? [0, 400, 1200] : [0, 2000, 4000];
    let last = { status: 'error', message: 'Network error' };
    for (const wait of waits) {
      if (wait) await new Promise(r => setTimeout(r, wait));
      try {
        const headers = shared
          ? { 'Content-Type': 'application/json', apikey: C.supabaseAnonKey, Authorization: `Bearer ${C.supabaseAnonKey}` }
          : { 'Content-Type': 'text/plain;charset=utf-8' };
        const res = await fetch(endpoint, { method: 'POST', headers, body });
        const text = await res.text();
        let json;
        try { json = JSON.parse(text); } catch (e) { last = { status: 'error', message: 'Unexpected response from the order system' }; continue; }
        if (json && json.status === 'success') return json;
        last = json || last;
        if (json && json.code !== 'busy') return json; // real validation error: do not retry
      } catch (e) {
        console.warn('Order send attempt failed:', e);
        last = { status: 'error', message: e.message === 'Failed to fetch' ? 'Network error' : e.message };
      }
    }
    return last;
  }

  async function placeOrder() {
    const T = t();
    if (S.sending) return;
    const gate = orderGate();
    if (gate !== 'open' && !canSubmitPaid()) {
      if (canReportAfterHoursSlip()) return submitAfterHoursSlip();
      syncOrderGate(); S.err = ''; renderCheckout(); return;
    }
    if (!S.room.trim()) { S.err = T.needRoom; renderCheckout(); $('#room').focus(); return; }
    if (!S.phone.trim()) { S.err = T.needPhone; renderCheckout(); $('#phone').focus(); return; }
    if (S.pay === 'qr' && !S.slip) { S.err = T.needSlip; renderCheckout(); return; }

    const m = byId(), EN = I18N.en;
    const items = Object.entries(S.cart).filter(([id]) => m[id]).map(([id, c]) => {
      const modInfo = modifierExtras(m[id], c.mods);
      const unit = m[id].price + modInfo.extraPrice;
      const enNote = [...modInfo.labelsEn, ...(c.notes || []).map(k => EN.quick[k]), c.text].filter(Boolean).join(', ');
      return {
        id, item: m[id], name: m[id].name, en: m[id].name_en || m[id].name, qty: c.qty, price: unit,
        station: Menu.stationOf ? Menu.stationOf(m[id]) : 'KITCHEN',
        mods: c.mods ? JSON.parse(JSON.stringify(c.mods)) : {},
        modLabels: modInfo.labels,
        notes: (c.notes || []).slice(),
        text: c.text || '',
        note: enNote
      };
    });
    if (!items.length) { S.err = T.selectOne; renderCheckout(); return; }
    if (items.some(it => isItemUnavailable(it.item)) && !(S.pay === 'qr' && S.slip)) {
      S.err = T.soldOutCartWarn;
      renderCheckout();
      return;
    }

    const b = bill(), tot = b.total, room = S.room.trim(), name = S.name.trim(), phone = S.phone.trim();
    const orderId = S.pendingOrderId || (S.pendingOrderId = newOrderId());

    // 100% compatible with live OrderSystem.gs v26+: embeds phone inside `name` so Sheet, KDS & printed slips show Phone immediately!
    const payload = {
      source: 'HOTEL',
      room: room,
      roomNumber: room,
      name: phone ? `${name} (${phone})` : name,
      phone: phone,
      menu: items.map(i => `${i.name} (x${i.qty})` + (i.note ? ` [${i.note}]` : '')).join(', '),
      items: items.map(i => ({ id: i.id, name: i.name, quantity: i.qty, price: i.price, note: i.note, station: i.station })),
      price: tot, subtotal: b.subtotal, serviceCharge: b.serviceCharge, serviceChargePercent: b.serviceChargePercent, vat: b.vat,
      orderId, payment: C.payBackend[S.pay],
      enforceHours: true,
      afterHoursPaid: false
    };

    S.sending = true; S.err = ''; renderCheckout();
    let result;
    try {
      if (S.pay === 'qr' && S.slip && S.slip.file) {
        payload.slip = { data: await compressImage(S.slip.file), mime: 'image/jpeg' };
      }
      result = await sendOrder(payload);
    } catch (e) {
      console.error('Order send failed:', e);
      result = { status: 'error', message: e.message };
    }
    S.sending = false;
    if (result && result.code === 'intake_closed') {
      applyIntake(result.hotelIntake);
      syncOrderGate();
      renderCheckout();
      return;
    }
    if (result && result.code === 'items_unavailable') {
      if (Array.isArray(result.unavailableMenuIds)) {
        S.unavailableIds = new Set(result.unavailableMenuIds);
        S.unavailableLoaded = true;
        picksKey = '';
      }
      S.err = T.soldOutCartWarn;
      renderCheckout();
      return;
    }
    if (result && result.code === 'hours_closed') {
      serverClock = null;
      syncOrderGate();
      refreshIntake();
      S.err = T.closedOrderBlocked(orderHoursLabel());
      renderCheckout();
      return;
    }
    if (!result || result.status !== 'success') {
      S.err = T.sendFail + (result && result.message ? ' (' + result.message + ')' : '');
      renderCheckout();
      return;
    }

    // กรณีโอนตอนร้านปิดแล้วหรือปิดรอบการขายแล้ว เซิร์ฟเวอร์จะบันทึกสลิปไว้ในแท็บ After-Hours Paid Slips แทนการส่งเข้าครัว
    if (result.afterHoursSlip === true) {
      if (S.slip) URL.revokeObjectURL(S.slip.url);
      S.rc = null;
      S.afterHoursReport = { reportId: result.reportId || orderId, room, name, phone, total: tot, time: new Date(), items };
      S.cart = {}; S.slip = null; S.slipInfo = null; S.pendingOrderId = null; S.err = '';
      picksKey = '';
      saveCart();
      go('receipt', 'replace');
      return;
    }

    const localSales = { ...(S.bestsellers || {}) };
    items.forEach(i => { localSales[i.id] = (localSales[i.id] || 0) + i.qty; });
    S.bestsellers = localSales;
    store.set('localStorage', LOCAL_SALES_KEY, localSales);

    if (S.slip) URL.revokeObjectURL(S.slip.url);
    S.afterHoursReport = null;
    S.rc = { orderId, room, name, phone, items, total: tot, subtotal: b.subtotal, serviceCharge: b.serviceCharge, serviceChargePercent: b.serviceChargePercent, vat: b.vat, time: new Date(), pay: S.pay, slipFailed: result.slip === 'failed', liveStatus: 'Pending', queueNo: '', cancelReason: '', editVersion: 0, editNote: '' };
    saveOrderHistory(S.rc);
    S.cart = {}; S.slip = null; S.slipInfo = null; S.pendingOrderId = null; S.err = '';
    picksKey = '';
    saveCart();
    go('receipt', 'replace');
  }

  async function submitAfterHoursSlip() {
    const T = t();
    if (S.sending) return;
    if (!S.room.trim()) { S.err = T.needRoom; renderCheckout(); $('#room').focus(); return; }
    if (!S.phone.trim()) { S.err = T.needPhone; renderCheckout(); $('#phone').focus(); return; }
    if (!S.slip || !S.slip.file) { S.err = T.needSlip; renderCheckout(); return; }

    const m = byId(), EN = I18N.en;
    const items = Object.entries(S.cart).filter(([id]) => m[id]).map(([id, c]) => {
      const modInfo = modifierExtras(m[id], c.mods);
      const unit = m[id].price + modInfo.extraPrice;
      const enNote = [...modInfo.labelsEn, ...(c.notes || []).map(k => EN.quick[k]), c.text].filter(Boolean).join(', ');
      return { id, name: m[id].name, quantity: c.qty, price: unit, note: enNote, station: Menu.stationOf ? Menu.stationOf(m[id]) : 'KITCHEN' };
    });
    const b = bill(), tot = items.length ? b.total : 0;
    const room = S.room.trim(), name = S.name.trim(), phone = S.phone.trim();
    const reportId = S.pendingOrderId || (S.pendingOrderId = 'AH-' + newOrderId());

    S.sending = true; S.err = ''; renderCheckout();
    let result;
    try {
      const slipData = await compressImage(S.slip.file);
      result = await sendOrder({
        action: 'reportAfterHoursSlip',
        reportId,
        roomNumber: room,
        name: phone ? `${name} (${phone})` : name,
        phone,
        items,
        price: tot > 0 ? tot : '',
        note: S.todayClosed ? 'ลูกค้าโอนเงินหลังปิดรอบการขาย' : 'ลูกค้าโอนเงินตอนร้านปิดแล้ว',
        slip: { data: slipData, mime: 'image/jpeg' }
      });
    } catch (e) {
      console.error('After-hours slip submit failed:', e);
      result = { status: 'error', message: e.message };
    }
    S.sending = false;
    if (!result || result.status !== 'success') {
      S.err = T.sendFail + (result && result.message ? ' (' + result.message + ')' : '');
      renderCheckout();
      return;
    }

    if (S.slip) URL.revokeObjectURL(S.slip.url);
    S.rc = null;
    S.afterHoursReport = { reportId: result.reportId || reportId, room, name, phone, total: tot, time: new Date(), items };
    S.cart = {}; S.slip = null; S.slipInfo = null; S.pendingOrderId = null; S.err = '';
    picksKey = '';
    saveCart();
    go('receipt', 'replace');
  }

  function download(href, filename) {
    const a = document.createElement('a');
    a.href = href; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
  }

  async function saveReceiptImage() {
    if (document.fonts) {
      await document.fonts.ready;
      const fontLoads = [document.fonts.load('400 22px "Noto Sans Thai"', 'ภาษาไทย')];
      if (S.lang === 'zh') fontLoads.push(document.fonts.load('400 22px "Noto Sans SC"', '简体中文'));
      const fontResults = await Promise.allSettled(fontLoads);
      if (fontResults.some(result => result.status === 'rejected')) {
        console.warn('Receipt web font unavailable; using system font fallbacks');
      }
    }
    const d = receiptData(), T = t(), W = 720, P = 48, LH = 36;
    const rows = [[T.orderNo, d.orderId], [T.date, d.timeStr], [T.roomL.replace(/\s*\*$/, ''), d.room]];
    if (d.name) rows.push([T.guestR, d.name]);
    if (d.phone) rows.push([T.phoneR, d.phone]);
    const H = P * 2 + 130 + (rows.length + d.items.length + 2 + (d.bill ? 3 : 0)) * LH + 50 + 3 * LH;
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = W; c.height = H;
    const font = (sz, w) => `${w || 400} ${sz}px "Noto Sans Thai", "Noto Sans SC", "Leelawadee UI", system-ui, sans-serif`;
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#201f1d'; g.textBaseline = 'middle';
    let y = P + 20;
    g.textAlign = 'center';
    g.font = font(30, 700); g.fillText('MANA RATCHAYOTHIN', W / 2, y); y += 40;
    g.font = font(20); g.fillStyle = '#605d5d'; g.fillText('In-Room Dining · Order Receipt', W / 2, y); y += 40;
    const dash = () => { g.strokeStyle = '#9b9797'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(P, y); g.lineTo(W - P, y); g.stroke(); g.setLineDash([]); y += LH * 0.7; };
    const kv = (k, v, bold) => {
      g.fillStyle = '#201f1d'; g.font = font(bold ? 26 : 22, bold ? 700 : 400);
      g.textAlign = 'left'; g.fillText(k, P, y, W * 0.62); g.textAlign = 'right'; g.fillText(v, W - P, y, W * 0.36); y += LH;
    };
    dash();
    rows.forEach(([k, v]) => kv(k, v));
    dash();
    d.items.forEach(i => kv(i.label, i.amount, true));
    dash();
    if (d.bill) {
      kv(T.subtotalL, fixed(d.bill.subtotal));
      kv(d.bill.serviceChargePercent === 0 ? T.serviceChargeWaivedL : T.serviceChargeL, fixed(d.bill.serviceCharge));
      kv(T.vatL, fixed(d.bill.vat));
    }
    kv(d.totalLabel, d.total + ' THB', true);
    kv(T.payment, d.payText);
    y += 10; g.textAlign = 'center'; g.font = font(18); g.fillStyle = '#605d5d';
    g.fillText(d.foot.length > 72 ? d.foot.slice(0, 72) + '…' : d.foot, W / 2, y, W - P * 2);
    download(c.toDataURL('image/png'), 'MANA-receipt-' + d.orderId + '.png');
    toast(T.saved);
  }

  let wineTaps = 0, wineTimer;
  function pickCat(c) {
    if (/^(wine|น้ำ)/i.test(c)) {
      wineTaps++; clearTimeout(wineTimer); wineTimer = setTimeout(() => { wineTaps = 0; }, 4000);
      if (wineTaps >= 9) { wineTaps = 0; if (!S.dev) S.devLogin = true; }
    }
    S.cat = c;
    render();
    centerActiveCat();
    const top = $('#cats-bar').offsetTop;
    if (window.scrollY > top) window.scrollTo({ top, behavior: 'smooth' });
  }

  let cropImg = null, pan = { x: 0, y: 0 }, drag = null;
  function drawCrop() {
    const c = $('#crop-canvas');
    if (!c || !cropImg) return;
    const g = c.getContext('2d'), B = 256, s = B / Math.min(cropImg.width, cropImg.height) * S.cz;
    const w = cropImg.width * s, h = cropImg.height * s;
    g.fillStyle = '#141312'; g.fillRect(0, 0, B, B);
    g.drawImage(cropImg, (B - w) / 2 + pan.x, (B - h) / 2 + pan.y, w, h);
  }
  function saveCrop() {
    const T = t(), B = 256, r = 1080 / B, s = B / Math.min(cropImg.width, cropImg.height) * S.cz;
    const c = document.createElement('canvas');
    c.width = c.height = 1080;
    c.getContext('2d').drawImage(cropImg, ((B - cropImg.width * s) / 2 + pan.x) * r, ((B - cropImg.height * s) / 2 + pan.y) * r, cropImg.width * s * r, cropImg.height * s * r);
    let u = c.toDataURL('image/webp', 0.82);
    if (!u.startsWith('data:image/webp')) u = c.toDataURL('image/jpeg', 0.82);
    const id = S.crop.id, next = { ...S.staged, [id]: u };
    if (!store.set('localStorage', STAGED_KEY, next)) { toast(T.imgFull); return; }
    S.staged = next; S.failed[id] = false; S.crop = null; cropImg = null;
    picksKey = '';
    render();
    toast(T.imgStaged);
  }
  async function uploadPhoto(id, dataUrl) {
    const [meta, data] = dataUrl.split(','), mime = meta.slice(5, meta.indexOf(';'));
    const cred = store.get('sessionStorage', DEV_CRED, {}) || {};
    const r = await fetch(C.appsScriptUrl, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'uploadImage', id, data, mime, user: cred.u || '', pass: cred.p || '' })
    });
    const j = await r.json();
    if (!j || j.status !== 'success' || !j.url) {
      const err = new Error((j && j.message) || 'upload failed');
      err.unauthorized = j && j.message === 'unauthorized';
      throw err;
    }
    return j.url;
  }
  function logoutDev() {
    store.del('sessionStorage', DEV_FLAG); store.del('sessionStorage', DEV_CRED);
    S.dev = false;
  }
  async function saveAllPhotos() {
    if (S.saving) return;
    const T = t(), entries = Object.entries(S.staged);
    if (!entries.length) return;
    S.saving = true; S.saveDone = 0; S.saveTotal = entries.length; renderDev();
    let ok = 0, fail = 0, unauth = false;
    for (const [id, dataUrl] of entries) {
      try {
        const url = await uploadPhoto(id, dataUrl);
        S.remote[id] = url + (url.includes('?') ? '&' : '?') + 't=' + Date.now();
        delete S.staged[id];
        store.set('localStorage', STAGED_KEY, S.staged);
        ok++;
      } catch (e) {
        console.error('Photo upload failed for', id, e);
        if (e.unauthorized) { unauth = true; break; }
        fail++;
      }
      S.saveDone++; renderDev();
    }
    S.saving = false;
    if (unauth) { logoutDev(); S.devLogin = true; render(); toast(T.unauthorized); return; }
    picksKey = '';
    render();
    toast(fail ? T.saveFail.replace('{n}', fail) : T.saveOk.replace('{n}', ok));
  }

  document.addEventListener('click', e => {
    if (e.target.closest('[data-stop="1"]') && !e.target.closest('[data-action]')) {
      e.stopPropagation();
      return;
    }
    const b = e.target.closest('[data-action]');
    if (!b) return;
    const a = b.dataset.action, id = b.dataset.id, T = t();
    switch (a) {
      case 'open-shop-info': S.shopOpen = true; $('#shop-info-modal').hidden = false; syncBodyLock(); break;
      case 'close-shop-info': S.shopOpen = false; $('#shop-info-modal').hidden = true; syncBodyLock(); break;
      case 'open-orders': S.ordersOpen = true; renderOrdersModal(); break;
      case 'close-orders': S.ordersOpen = false; renderOrdersModal(); break;
      case 'view-history-order': {
        const o = S.history[Number(b.dataset.idx)];
        if (o) { S.rc = o; S.ordersOpen = false; go('receipt', 'push'); }
        break;
      }
      case 'reorder-history': {
        if (orderGate() !== 'open') { syncOrderGate(); toast(closedMsg()); break; }
        const o = S.history[Number(b.dataset.idx)];
        const m = byId();
        if (o && Array.isArray(o.items)) {
          let added = 0;
          o.items.forEach(i => {
            if (!m[i.id] || isItemUnavailable(m[i.id])) return;
            const prev = S.cart[i.id];
            S.cart[i.id] = {
              qty: (prev ? prev.qty : 0) + i.qty,
              notes: (i.notes || []).slice(),
              text: i.text || '',
              mods: i.mods ? JSON.parse(JSON.stringify(i.mods)) : {}
            };
            added++;
          });
          S.ordersOpen = false; picksKey = ''; saveCart(); render();
          toast(added ? T.reordered : T.soldOutToast);
        }
        break;
      }
      case 'lang': S.lang = b.dataset.v; store.set('localStorage', LANG_KEY, S.lang); render(); break;
      case 'toggle-skin-panel': S.skinOpen = !S.skinOpen; renderHeader(); break;
      case 'set-skin': S.skin = b.dataset.skin; store.set('localStorage', SKIN_KEY, S.skin); applySkin(); renderHeader(); break;
      case 'set-accent':
        S.accent = b.dataset.color; store.set('localStorage', ACCENT_KEY, S.accent);
        if ($('#custom-accent-input')) $('#custom-accent-input').value = S.accent;
        applySkin(); renderHeader(); break;
      case 'reset-accent': S.accent = ''; store.del('localStorage', ACCENT_KEY); applySkin(); renderHeader(); break;
      case 'cat': pickCat(catList()[Number(b.dataset.k)]); break;
      case 'quick-add': {
        e.stopPropagation();
        if (S.dev) { const inp = $('#img-file'); inp.dataset.id = id; inp.value = ''; inp.click(); break; }
        if (orderGate() !== 'open') { syncOrderGate(); toast(closedMsg()); break; }
        const item = byId()[id];
        if (!item) break;
        if (isItemUnavailable(item)) { toast(T.soldOutToast); break; }
        const needsReq = !S.cart[id] && Menu.modifiersFor && Menu.modifiersFor(item).some(g => g.required);
        if (needsReq) { openDish(id); break; }
        setQty(id, itemQty(item) + 1);
        toast('+1 ' + names(item).title);
        break;
      }
      case 'quick-dec': {
        e.stopPropagation();
        const item = byId()[id];
        if (!item) break;
        setQty(id, itemQty(item) - 1);
        break;
      }
      case 'open':
        if (S.dev) { const inp = $('#img-file'); inp.dataset.id = id; inp.value = ''; inp.click(); }
        else openDish(id);
        break;
      case 'dish-close': S.dish = null; S.derr = ''; render(); break;
      case 'dish-dec': S.dq = Math.max(S.cart[S.dish] ? 0 : 1, S.dq - 1); renderDish(); break;
      case 'dish-inc': S.dq = Math.min(99, S.dq + 1); renderDish(); break;
      case 'dish-mod': {
        const g = b.dataset.g, o = b.dataset.o, type = b.dataset.t;
        if (type === 'multi') {
          const cur = Array.isArray(S.dmods[g]) ? S.dmods[g].slice() : [];
          const idx = cur.indexOf(o);
          if (idx >= 0) cur.splice(idx, 1); else cur.push(o);
          S.dmods[g] = cur;
        } else {
          S.dmods[g] = S.dmods[g] === o ? '' : o;
        }
        S.derr = ''; renderDish(); break;
      }
      case 'dish-note': {
        const k = Number(b.dataset.k), i = S.dnotes.indexOf(k);
        if (i >= 0) S.dnotes.splice(i, 1); else S.dnotes.push(k);
        renderDish(); break;
      }
      case 'dish-commit': commitDish(); break;
      case 'go-menu': go('menu', 'push'); break;
      case 'line-inc': setQty(id, S.cart[id].qty + 1); break;
      case 'line-dec': setQty(id, S.cart[id].qty - 1); break;
      case 'line-edit': openDish(id); break;
      case 'remove-soldout': {
        const m = byId();
        Object.keys(S.cart).forEach(cid => { if (m[cid] && isItemUnavailable(m[cid])) delete S.cart[cid]; });
        S.pendingOrderId = null; S.err = ''; picksKey = '';
        saveCart();
        if (S.screen === 'checkout' && !count() && canOrder()) go('menu', 'replace');
        else render();
        break;
      }
      case 'daily-notice-ack': closeDailyNotice(true); break;
      case 'daily-notice-paid':
        closeDailyNotice(true);
        if (canOrder()) { toast(t().kitchenOpen(orderHoursLabel(), C.etaMinutes || '20–30')); break; }
        // Reuse the existing paid-slip report flow; this is never a new food order.
        S.pay = 'qr'; S.err = '';
        go('checkout', 'push');
        refreshIntake();
        break;
      case 'open-after-hours-slip':
        S.pay = 'qr'; S.err = '';
        go('checkout', 'push');
        refreshIntake();
        break;
      case 'send-after-hours-slip':
        submitAfterHoursSlip();
        break;
      case 'pay': if (!canOrder() && b.dataset.v !== 'qr') { syncOrderGate(); break; } S.pay = b.dataset.v; S.err = ''; renderCheckout(); break;
      case 'retry-qr': S.qrRetry = 0; mountQrIntoSlot(total()); break;
      case 'save-qr': {
        if (!canOrder()) { syncOrderGate(); break; }
        const c = document.querySelector('#qr-slot canvas');
        if (c) { download(c.toDataURL('image/png'), 'MANA-QR-' + total() + 'THB.png'); toast(T.qrSaved); }
        break;
      }
      case 'place': placeOrder(); break;
      case 'refresh-status': refreshLiveOrderStatus(); break;
      case 'save-receipt': saveReceiptImage(); break;
      case 'print-receipt': printReceiptSlips('all'); break;
      case 'print-one': printReceiptSlips(b.dataset.slip); break;
      case 'order-more': S.rc = null; S.afterHoursReport = null; menuScrollY = 0; go('menu', 'replace'); break;
      case 'dev-save': saveAllPhotos(); break;
      case 'dev-history': openHistoricalOrder(); break;
      case 'dev-add-menu': openAddMenu(); break;
      case 'add-menu-close': S.addMenu = null; render(); break;
      case 'history-close': S.historicalOrder = null; render(); break;
      case 'history-add-item':
        if (S.historicalOrder) { S.historicalOrder.items.push({ id: '', quantity: 1, note: '' }); renderHistoricalOrder(); }
        break;
      case 'history-remove-item':
        if (S.historicalOrder) { S.historicalOrder.items.splice(Number(b.dataset.index), 1); renderHistoricalOrder(); }
        break;
      case 'dev-reset':
        store.del('localStorage', STAGED_KEY); S.staged = {}; picksKey = ''; render(); toast(T.imgReset); break;
      case 'dev-logout': logoutDev(); render(); break;
    }
  });

  $('#dish').addEventListener('click', e => { if (e.target.classList.contains('backdrop')) { S.dish = null; S.derr = ''; render(); } });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (S.addMenu) { S.addMenu = null; render(); }
      else if (S.historicalOrder) { S.historicalOrder = null; render(); }
      else if (S.crop) { S.crop = null; render(); }
      else if (S.devLogin) { S.devLogin = false; render(); }
      else if (S.dish) { S.dish = null; S.derr = ''; render(); }
      else if (S.shopOpen) { S.shopOpen = false; $('#shop-info-modal').hidden = true; syncBodyLock(); }
      else if (S.ordersOpen) { S.ordersOpen = false; renderOrdersModal(); }
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-action]')) {
      e.preventDefault(); e.target.click();
    }
  });

  $('#history-form').addEventListener('submit', e => {
    e.preventDefault();
    submitHistoricalOrder();
  });
  $('#add-menu-form').addEventListener('submit', e => {
    e.preventDefault();
    submitAddMenu();
  });

  function clearCheckoutErr() {
    if (S.err) { S.err = ''; const p = $('#checkout .err-text'); if (p) p.hidden = true; }
  }
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.id.startsWith('history-') || el.dataset.historyField) updateHistoricalField(el);
    else if (el.id.startsWith('add-menu-')) updateAddMenuField(el);
    else if (el.id === 'q') { S.q = el.value; renderPicks(); renderItems(); }
    else if (el.id === 'custom-accent-input') {
      S.accent = el.value;
      store.set('localStorage', ACCENT_KEY, S.accent);
      applySkin();
      renderHeader();
    }
    else if (el.id === 'room') { S.room = el.value; store.set('localStorage', ROOM_KEY, S.room); clearCheckoutErr(); }
    else if (el.id === 'guest') { S.name = el.value; store.set('localStorage', GUEST_KEY, S.name); clearCheckoutErr(); }
    else if (el.id === 'phone') { S.phone = el.value; store.set('localStorage', PHONE_KEY, S.phone); clearCheckoutErr(); }
    else if (el.id === 'dish-text') S.dtext = el.value;
    else if (el.id === 'crop-zoom') { S.cz = Number(el.value); drawCrop(); }
  });

  document.addEventListener('change', async e => {
    const el = e.target;
    if (el.id.startsWith('history-') || el.dataset.historyField) {
      updateHistoricalField(el);
    } else if (el.id.startsWith('add-menu-')) {
      updateAddMenuField(el);
    } else if (el.id === 'slip-input') {
      const f = el.files && el.files[0];
      if (!f) return;
      if (!/^image\//.test(f.type)) { S.err = t().slipBad; renderCheckout(); return; }
      if (S.slip) URL.revokeObjectURL(S.slip.url);
      S.slip = { file: f, name: f.name, url: URL.createObjectURL(f) };
      S.slipInfo = null; S.slipChecking = true; S.err = '';
      renderCheckout();
      if (window.SlipVerify) {
        const info = await window.SlipVerify.inspectSlip(f);
        if (S.slip && S.slip.file === f) { S.slipInfo = info; S.slipChecking = false; renderCheckout(); }
      } else { S.slipChecking = false; renderCheckout(); }
    } else if (el.id === 'img-file') {
      const f = el.files && el.files[0], id = el.dataset.id;
      if (!f || !id) return;
      const im = new Image();
      im.onload = () => { cropImg = im; pan = { x: 0, y: 0 }; S.crop = { id }; S.cz = 1; render(); };
      im.onerror = () => toast(t().slipBad);
      im.src = URL.createObjectURL(f);
    }
  });

  document.addEventListener('error', e => {
    const el = e.target;
    if (el.tagName !== 'IMG' || !el.dataset.imgId) return;
    const id = el.dataset.imgId, item = byId()[id];
    if (item && item.image && /^https?:\/\//.test(item.image) && !item.image.includes('***') && el.src !== item.image && !el.dataset.triedRemote) {
      el.dataset.triedRemote = '1'; el.src = item.image; return;
    }
    S.failed[id] = true;
    const box = el.closest('.media');
    if (box) { const ph = document.createElement('span'); ph.className = 'ph ' + box.className.replace('media', '').trim(); ph.textContent = id; box.replaceWith(ph); }
  }, true);

  $('#dev-form').addEventListener('submit', e => {
    e.preventDefault();
    const u = $('#dev-u').value.trim(), p = $('#dev-p').value.trim();
    if (!u || !p) { $('#dev-err').hidden = false; return; }
    store.set('sessionStorage', DEV_FLAG, true);
    store.set('sessionStorage', DEV_CRED, { u, p });
    S.dev = true; S.devLogin = false;
    render();
  });
  $('#dev-cancel').addEventListener('click', () => { S.devLogin = false; render(); });
  $('#crop-cancel').addEventListener('click', () => { S.crop = null; cropImg = null; render(); });
  $('#crop-save').addEventListener('click', saveCrop);
  const cc = $('#crop-canvas');
  cc.addEventListener('pointerdown', e => { drag = { x: e.clientX - pan.x, y: e.clientY - pan.y }; cc.setPointerCapture(e.pointerId); });
  cc.addEventListener('pointermove', e => { if (!drag) return; pan = { x: e.clientX - drag.x, y: e.clientY - drag.y }; drawCrop(); });
  ['pointerup', 'pointercancel'].forEach(ev => cc.addEventListener(ev, () => { drag = null; }));

  window.addEventListener('beforeunload', e => {
    if (S.dev && Object.keys(S.staged).length) { e.preventDefault(); e.returnValue = ''; }
  });

  wireCarousel($('#cats'), '#cats-prev', '#cats-next', el => Math.max(160, el.clientWidth * 0.7));
  wireCarousel($('#picks-row'), '#picks-prev', '#picks-next', el => 162 * Math.max(1, Math.floor(el.clientWidth / 162) - 1));
  $('#bar-go').addEventListener('click', () => {
    if (!canCheckout()) { syncOrderGate(); toast(closedMsg()); return; }
    if (count()) { S.err = ''; go('checkout', 'push'); refreshIntake(); }
  });

  if (location.hash === '#receipt' && S.history.length) {
    S.rc = S.history[0];
    S.screen = 'receipt';
  } else if (location.hash) {
    history.replaceState(null, '', location.pathname + location.search);
  }
  render();

  // Re-render when background menu refresh delivers fresh data (Stale-While-Revalidate)
  window.addEventListener('mana-menu-updated', e => {
    if (e.detail?.items) {
      S.menu = e.detail.items; S.menuState = 'ok';
      const m = byId();
      Object.keys(S.cart).forEach(id => { if (!m[id]) delete S.cart[id]; });
      saveCart();
      render();
    }
  });

  Menu.loadMenu().then(({ items, source }) => {
    S.menu = items; S.menuState = 'ok';
    if (source === 'fallback') console.info('Menu loaded from offline fallback (data/menu-data.js)');
    const m = byId();
    Object.keys(S.cart).forEach(id => { if (!m[id]) delete S.cart[id]; });
    saveCart();
    render();
  }).catch(e => { console.error(e); S.menuState = 'error'; render(); });

  let intakeSupported = true;
  async function refreshIntake() {
    if (document.hidden || !intakeSupported || C.orderBackend === 'supabase') return;
    try {
      const startedAt = performance.now();
      const res = await fetch(C.appsScriptUrl + '?action=getHotelIntake&_=' + Date.now(), { cache: 'no-store' });
      const json = await res.json();
      if (json.status === 'success') applyIntake(json.hotelIntake, performance.now() - startedAt);
      else if (json.message === 'unknown action') intakeSupported = false; // Apps Script รุ่นก่อนมีปุ่มพักรับ
      syncOrderGate();
    } catch (e) { /* ถามสถานะไม่ได้ ใช้ค่าล่าสุดไปก่อน เซิร์ฟเวอร์เช็กซ้ำตอนส่งออร์เดอร์ */ }
  }
  refreshIntake();
  setInterval(() => { if (S.gate !== orderGate()) syncOrderGate(); }, 250); // hide payment QR at the cutoff even on an already-open checkout
  setInterval(refreshIntake, 30000);

  let photoSyncSupported = null;
  async function refreshPhotos() {
    if (document.hidden || photoSyncSupported === false) return;
    try {
      const images = await Menu.fetchCloudPhotos();
      photoSyncSupported = !!images;
      if (!images) return;
      if (images && JSON.stringify(images) !== JSON.stringify(S.remote)) {
        S.remote = images; S.failed = {}; picksKey = '';
        if (S.screen === 'menu' && !S.dish) render();
      }
    } catch (e) { photoSyncSupported = false; }
  }
  refreshPhotos();
  setInterval(refreshPhotos, C.photoPollMs || 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      syncOrderGate();
      refreshIntake();
      refreshPhotos();
    }
  });

  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* ignore */ });
  }
})();
