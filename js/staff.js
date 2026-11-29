// Staff order-confirmation queue: call every guest and confirm before the kitchen starts.
(() => {
  'use strict';
  const C = window.CONFIG || {};
  const TOKEN_KEY = 'mana_kds_token';
  const POLL_MS = 15000;
  const NO_CONTACT_REASON = 'ติดต่อลูกค้าไม่ได้';
  const $ = s => document.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get: () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } },
    set: v => { try { v ? localStorage.setItem(TOKEN_KEY, v) : localStorage.removeItem(TOKEN_KEY); } catch (e) { /* private mode */ } }
  };

  let token = store.get();
  let orders = [], maxAttempts = 3, targetMin = C.confirmTargetMinutes || 5;
  let busy = {}, seen = null, timer = null, audio = null;

  const bangkokDay = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(d);
  const hhmm = iso => iso ? new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }) : '';
  const minutesAgo = iso => iso ? Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000)) : null;
  const fmtPhone = p => /^0\d{9}$/.test(p) ? p.slice(0, 3) + '-' + p.slice(3, 6) + '-' + p.slice(6) : p;

  function show(screen) {
    $('#login').hidden = screen !== 'login';
    $('#app').hidden = screen !== 'app';
  }

  // Short two-tone chime when a new order needs a call (audio unlocks after the login click)
  function chime() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [880, 1175].forEach((f, i) => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = f; o.connect(g); g.connect(audio.destination);
        const t0 = audio.currentTime + i * 0.18;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
        o.start(t0); o.stop(t0 + 0.17);
      });
    } catch (e) { /* audio unavailable */ }
  }

  async function load() {
    clearTimeout(timer);
    try {
      const res = await fetch(C.appsScriptUrl + '?action=getOrders&_=' + Date.now());
      const j = await res.json();
      if (!j || j.status !== 'success') throw new Error(j && j.message || 'โหลดออร์เดอร์ไม่สำเร็จ');
      orders = j.orders || [];
      if (j.maxCallAttempts) maxAttempts = j.maxCallAttempts;
      if (j.confirmTargetMinutes) targetMin = j.confirmTargetMinutes;
      const waiting = orders.filter(o => o.needsConfirmation).map(o => o.orderId);
      if (seen && waiting.some(id => !seen.has(id))) chime();
      seen = new Set(waiting);
      $('#load-err').hidden = true;
      $('#updated').textContent = 'อัปเดต ' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch (e) {
      $('#load-err').textContent = 'เชื่อมต่อระบบออร์เดอร์ไม่ได้: ' + e.message + ' · จะลองใหม่อัตโนมัติ';
      $('#load-err').hidden = false;
    }
    render();
    timer = setTimeout(load, POLL_MS);
  }

  function itemList(o) {
    return `<ul class="items">${(o.items || []).map(i =>
      `<li class="${String(i.status).toLowerCase() === 'cancelled' ? 'cancelled' : ''}">${esc(i.name)}${i.quantity ? ' ×' + esc(i.quantity) : ''}</li>`).join('')}</ul>`;
  }

  function card(o) {
    const age = minutesAgo(o.createdAt), late = o.confirmLate || (age != null && age >= targetMin);
    const b = busy[o.orderId];
    const canNoContact = (o.cancelReasonOptions || []).indexOf(NO_CONTACT_REASON) >= 0;
    const phone = o.phone
      ? `<a class="tel" href="tel:${esc(o.phone)}">📞 ${esc(fmtPhone(o.phone))}</a>`
      : `<div class="tel none">ไม่มีเบอร์ (แอปเวอร์ชันเก่า) · โทรเข้าห้องหรือขึ้นไปยืนยันที่ห้อง</div>`;
    return `<article class="card${late ? ' late' : ''}" data-id="${esc(o.orderId)}">
      <div class="row"><span class="room">ห้อง ${esc(o.room)}</span><span>${esc(o.name || '')}</span>
        <span class="age">${age == null ? esc(o.time) : age + ' นาที'}${late ? ' · เกิน ' + targetMin + ' นาที' : ''}</span></div>
      ${phone}
      ${itemList(o)}
      <div class="row meta"><span>ยอด ${esc(o.price || '-')} ฿</span><span>· ${esc(o.payment || '-')}</span><span>· ${esc(o.orderId)}</span></div>
      ${o.callAttempts ? `<div class="attempts">โทรไม่ติดแล้ว ${o.callAttempts}/${maxAttempts} ครั้ง</div>` : ''}
      <div class="actions">
        <button class="btn ok" data-act="confirmed" ${b ? 'disabled' : ''}>✓ ลูกค้ายืนยันแล้ว</button>
        <button class="btn warn" data-act="no_answer" ${b ? 'disabled' : ''}>โทรไม่ติด</button>
        ${canNoContact ? `<button class="btn danger full" data-act="cancel" ${b ? 'disabled' : ''}>ยกเลิกออร์เดอร์ · ติดต่อลูกค้าไม่ได้</button>` : ''}
      </div>
      <p class="err" data-err hidden></p>
    </article>`;
  }

  function render() {
    const waiting = orders.filter(o => o.needsConfirmation)
      .sort((a, b) => Date.parse(a.createdAt || 0) - Date.parse(b.createdAt || 0));
    const count = $('#count');
    count.hidden = !waiting.length; count.textContent = waiting.length;
    document.title = (waiting.length ? '(' + waiting.length + ') ' : '') + 'Order Confirm · MANA';
    $('#queue').innerHTML = waiting.length ? waiting.map(card).join('') : '<div class="empty">ไม่มีออร์เดอร์รอโทรยืนยัน ✓</div>';

    const today = bangkokDay(new Date());
    const done = orders.filter(o => o.confirmed && o.confirmedAt && bangkokDay(new Date(o.confirmedAt)) === today)
      .sort((a, b) => Date.parse(b.confirmedAt) - Date.parse(a.confirmedAt)).slice(0, 20);
    $('#done').innerHTML = done.length ? done.map(o => {
      const wait = o.createdAt ? Math.round((Date.parse(o.confirmedAt) - Date.parse(o.createdAt)) / 60000) : null;
      return `<div class="done-item"><strong>ห้อง ${esc(o.room)}</strong><span>ยืนยัน ${esc(hhmm(o.confirmedAt))}</span>
        ${wait != null ? `<span>ใช้เวลา ${wait} นาที</span>` : ''}<span>${esc(o.status)}</span></div>`;
    }).join('') : '<p class="meta">ยังไม่มี</p>';
  }

  async function post(body) {
    const res = await fetch(C.appsScriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ token }, body)) });
    const j = await res.json();
    if (!j || j.status !== 'success') throw new Error(j && j.message || 'บันทึกไม่สำเร็จ');
    return j;
  }

  async function act(orderId, kind, el) {
    if (kind === 'cancel' && !confirm('ยกเลิกออร์เดอร์นี้ด้วยเหตุผล "' + NO_CONTACT_REASON + '" ?')) return;
    busy[orderId] = true; render();
    try {
      if (kind === 'cancel') await post({ action: 'updateStatus', orderId, status: 'Cancelled', reason: NO_CONTACT_REASON });
      else await post({ action: 'confirmOrder', orderId, result: kind });
      delete busy[orderId];
      await load();
    } catch (e) {
      delete busy[orderId]; render();
      if (e.message === 'KDS authorization failed') { logout('รหัส KDS ไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่'); return; }
      const box = document.querySelector(`.card[data-id="${CSS.escape(orderId)}"] [data-err]`);
      if (box) { box.textContent = e.message; box.hidden = false; }
    }
  }

  function logout(msg) {
    token = ''; store.set(''); clearTimeout(timer);
    $('#login-err').textContent = msg || ''; $('#login-err').hidden = !msg;
    show('login'); $('#token').focus();
  }

  function login() {
    const v = $('#token').value.trim();
    if (!v) { $('#login-err').textContent = 'กรุณาใส่รหัส'; $('#login-err').hidden = false; return; }
    token = v; store.set(v); $('#token').value = '';
    chime(); // unlock audio with a user gesture
    show('app'); load();
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b) act(b.closest('.card').dataset.id, b.dataset.act, b);
  });
  $('#login-btn').addEventListener('click', login);
  $('#token').addEventListener('keydown', e => { if (e.key === 'Enter') login(); });
  $('#refresh').addEventListener('click', load);
  $('#logout').addEventListener('click', () => logout());
  setInterval(() => { if (!$('#app').hidden) render(); }, 30000); // keep "minutes ago" fresh

  if (token) { show('app'); load(); } else show('login');
})();
