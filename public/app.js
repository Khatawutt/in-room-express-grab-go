(() => {
  const $ = s => document.querySelector(s);
  const fmt = n => Number(n).toLocaleString('th-TH');
  const TH_DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
  const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const thDate = iso => { const [y, m, d] = iso.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1, d)); return `${TH_DOW[dt.getUTCDay()]} ${d} ${TH_MON[m - 1]} ${y + 543}`; };
  const PAY_LABEL = { unpaid: 'รอชำระเงิน', slip_uploaded: 'แนบสลิปแล้ว · รอร้านตรวจสอบ', paid: 'ชำระเงินแล้ว ✓', cancelled: 'ยกเลิก' };

  let cfg = null;
  const qty = {};
  let pickupDate = '', pickupSlot = '', branchId = '';
  let current = null; // { order, token }

  async function api(path, opts) {
    const r = await fetch(path, opts);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'เกิดข้อผิดพลาด');
    return j;
  }

  function renderProducts() {
    $('#products').innerHTML = cfg.products.map(p => `
      <article class="product" data-id="${p.id}">
        <img src="${p.img}" alt="${esc(p.name)}" loading="lazy">
        <div class="body">
          <h3>${esc(p.nameTh)}</h3>
          <div class="en">${esc(p.name)}</div>
          <ul>${p.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
          <div class="row">
            <div class="price">${fmt(p.price)}.- <small>/ กล่อง</small></div>
            <div class="stepper">
              <button type="button" data-d="-1" aria-label="ลด">−</button>
              <output>0</output>
              <button type="button" data-d="1" aria-label="เพิ่ม">+</button>
            </div>
          </div>
        </div>
      </article>`).join('');
    cfg.products.forEach(p => (qty[p.id] = 0));
    $('#products').addEventListener('click', e => {
      const b = e.target.closest('button[data-d]');
      if (!b) return;
      const card = b.closest('.product');
      const id = card.dataset.id;
      qty[id] = Math.max(0, Math.min(50, qty[id] + Number(b.dataset.d)));
      card.querySelector('output').textContent = qty[id];
      card.classList.toggle('selected', qty[id] > 0);
      updateSummary();
    });
  }

  function renderPickup() {
    const dates = [];
    const start = new Date(cfg.pickupStart + 'T00:00:00Z');
    const end = new Date(cfg.pickupEnd + 'T00:00:00Z');
    const todayBkk = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
      const iso = d.toISOString().slice(0, 10);
      if (iso > todayBkk) dates.push(iso);
    }
    $('#dates').innerHTML = dates.map(iso => {
      const [y, m, d] = iso.split('-').map(Number);
      const dow = TH_DOW[new Date(iso + 'T00:00:00Z').getUTCDay()];
      return `<button type="button" class="chip" data-v="${iso}">${dow}<span class="d">${d} ${TH_MON[m - 1]}</span></button>`;
    }).join('') || '<p class="muted">ไม่มีวันรับที่เปิดให้เลือก</p>';
    $('#branches').innerHTML = cfg.branches.map(b => `
      <div class="branch" role="button" tabindex="0" data-v="${b.id}">
        <span class="bn">${esc(b.name)}</span>
        ${b.address ? `<span class="bd">${esc(b.address)}</span>` : ''}
        <span class="bd">${esc(b.hours)}</span>
        ${b.mapUrl ? `<a href="${esc(b.mapUrl)}" target="_blank" rel="noopener">ดูแผนที่ ↗</a>` : ''}
      </div>`).join('');
    const pickBranch = el => {
      branchId = el.dataset.v;
      [...$('#branches').children].forEach(x => x.classList.toggle('on', x === el));
      renderSlots();
    };
    $('#branches').addEventListener('click', e => { if (e.target.closest('a')) return; const c = e.target.closest('.branch'); if (c) pickBranch(c); });
    $('#branches').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('branch')) { e.preventDefault(); pickBranch(e.target); } });
    renderSlots();
    $('#dates').addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c) return; pickupDate = c.dataset.v; [...$('#dates').children].forEach(x => x.classList.toggle('on', x === c)); });
    $('#slots').addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c || c.disabled) return; pickupSlot = c.dataset.v; [...$('#slots').children].forEach(x => x.classList.toggle('on', x === c)); });
  }

  function slotFits(slot, b) {
    const m = /^(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/.exec(slot || '');
    if (!m || !b) return true;
    const st = +m[1] + +m[2] / 60, en = +m[3] + +m[4] / 60;
    return st >= b.openHour && en <= b.closeHour;
  }

  function renderSlots() {
    const b = cfg.branches.find(x => x.id === branchId);
    if (pickupSlot && b && !slotFits(pickupSlot, b)) pickupSlot = '';
    $('#slots').innerHTML = cfg.pickupSlots.map(s => {
      const ok = !b || slotFits(s, b);
      return `<button type="button" class="chip${s === pickupSlot ? ' on' : ''}" data-v="${esc(s)}"${ok ? '' : ' disabled title="สาขานี้ยังไม่เปิดในช่วงเวลานี้"'}>${esc(s)} น.</button>`;
    }).join('');
    const hidden = b ? cfg.pickupSlots.filter(s => !slotFits(s, b)) : [];
    $('#slotNote').textContent = !b ? 'เลือกสาขาก่อน แล้วระบบจะแสดงช่วงเวลาที่สาขานั้นเปิด'
      : hidden.length ? `${b.name} ${b.hours} — ช่วง ${hidden.join(', ')} น. เลือกไม่ได้` : '';
  }

  function updateSummary() {
    const lines = cfg.products.filter(p => qty[p.id] > 0);
    const total = lines.reduce((s, p) => s + p.price * qty[p.id], 0);
    $('#summaryLines').innerHTML = lines.length
      ? lines.map(p => `<div class="line-item"><span>${esc(p.nameTh)} × ${qty[p.id]}</span><span>${fmt(p.price * qty[p.id])} บาท</span></div>`).join('')
      : 'ยังไม่ได้เลือกสินค้า';
    $('#total').textContent = `${fmt(total)} บาท`;
  }

  async function submitOrder(e) {
    e.preventDefault();
    const f = e.target.elements;
    const err = $('#formError');
    err.textContent = '';
    const data = {
      name: f.name.value.trim(), phone: f.phone.value.replace(/[\s-]/g, ''), line: f.line.value.trim(),
      note: f.note.value.trim(), website: f.website.value, fulfillment: 'pickup', branch: branchId, pickupDate, pickupSlot, qty
    };
    if (!Object.values(qty).some(q => q > 0)) return (err.textContent = 'กรุณาเลือกสินค้าอย่างน้อย 1 กล่อง');
    if (!data.name) return (err.textContent = 'กรุณากรอกชื่อผู้รับ');
    if (!/^(\+?66|0)\d{8,9}$/.test(data.phone)) return (err.textContent = 'กรุณากรอกเบอร์โทรให้ถูกต้อง');
    if (!branchId) return (err.textContent = 'กรุณาเลือกสาขาที่จะรับสินค้า');
    if (!pickupDate) return (err.textContent = 'กรุณาเลือกวันรับสินค้า');
    if (!pickupSlot) return (err.textContent = 'กรุณาเลือกช่วงเวลารับสินค้า');
    const btn = $('#submitBtn');
    btn.disabled = true; btn.textContent = 'กำลังส่งออเดอร์...';
    try {
      const j = await api('/api/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      current = { order: j.order, token: j.token };
      try { localStorage.setItem('lastOrder', JSON.stringify({ id: j.order.id, t: j.token })); } catch {}
      history.replaceState(null, '', `/?order=${j.order.id}&t=${j.token}`);
      showOrder();
    } catch (ex) {
      err.textContent = ex.message;
    } finally {
      btn.disabled = false; btn.textContent = 'ยืนยันพรีออเดอร์';
    }
  }

  function showOrder() {
    const { order: o, token } = current;
    $('#order').classList.add('hidden');
    $('#closed').classList.add('hidden');
    $('#done').classList.remove('hidden');
    $('#oId').textContent = o.id;
    $('#oLink').value = `${location.origin}/?order=${o.id}&t=${token}`;
    $('#oDetail').innerHTML =
      o.items.map(i => `<div class="line-item"><span>${esc(i.name)} × ${i.qty}</span><span>${fmt(i.subtotal)} บาท</span></div>`).join('') +
      `<div class="total-row"><span>ยอดรวม</span><strong>${fmt(o.total)} บาท</strong></div>
       <dl class="kv"><dt>ชื่อ</dt><dd>${esc(o.name)}</dd><dt>เบอร์โทร</dt><dd>${esc(o.phone)}</dd>
       ${o.line ? `<dt>LINE</dt><dd>${esc(o.line)}</dd>` : ''}
       ${o.branchName ? `<dt>รับที่สาขา</dt><dd>${esc(o.branchName)}${(() => { const b = cfg.branches.find(x => x.id === o.branchId); return b ? `<br><small class="muted">${b.address ? esc(b.address) + ' · ' : ''}${esc(b.hours)}</small>${b.mapUrl ? ` <a href="${esc(b.mapUrl)}" target="_blank" rel="noopener">แผนที่ ↗</a>` : ''}` : ''; })()}</dd>` : ''}
       <dt>วันรับ</dt><dd>${thDate(o.pickupDate)} · ${esc(o.pickupSlot)} น.</dd>
       ${o.note ? `<dt>หมายเหตุ</dt><dd>${esc(o.note)}</dd>` : ''}</dl>`;
    const pill = $('#oStatus');
    pill.className = 'status-pill ' + o.paymentStatus;
    pill.textContent = PAY_LABEL[o.paymentStatus] || o.status;
    renderPay(o);
    $('#slipCard').classList.toggle('hidden', o.paymentStatus === 'paid' || o.paymentStatus === 'cancelled');
    if (o.hasSlip) $('#slipState').textContent = `ได้รับสลิปแล้ว (${o.slipUploadedAt}) · หากต้องการส่งใหม่ เลือกรูปอีกครั้งได้`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderPay(o) {
    const body = $('#payBody');
    if (o.paymentStatus === 'paid') { body.innerHTML = '<p>ร้านได้รับยอดชำระแล้ว ขอบคุณค่ะ 🎄</p>'; return; }
    let html = `<p class="muted center">ยอดที่ต้องชำระ</p><div class="amount">${fmt(o.total)} บาท</div>
      <p class="center">สแกนจ่ายผ่าน Thai QR Payment แล้วกรอกยอดตามออเดอร์</p>
      <img class="qr qr-payment" src="/img/mana-promptpay-qr.png" alt="Thai QR Payment สำหรับชำระเงินให้ MANA">`;
    if (cfg.bankInfo) html += `<p>หรือโอนเข้าบัญชีธนาคาร</p><div class="bank">${esc(cfg.bankInfo)}</div>`;
    body.innerHTML = html;
  }

  // ---- slip upload (resize in browser to keep it small) ----
  let slipData = '';
  function resizeImage(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const max = 1600;
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('อ่านไฟล์รูปไม่ได้ ลองเลือกรูปอื่น'));
      img.src = url;
    });
  }
  $('#slipFile').addEventListener('change', async e => {
    const f = e.target.files[0];
    $('#slipError').textContent = '';
    if (!f) return;
    try {
      slipData = await resizeImage(f);
      $('#slipPreview').src = slipData;
      $('#slipPreview').classList.remove('hidden');
      $('#slipUpload').classList.remove('hidden');
    } catch (ex) { $('#slipError').textContent = ex.message; }
  });
  $('#slipUpload').addEventListener('click', async () => {
    if (!slipData || !current) return;
    const btn = $('#slipUpload');
    btn.disabled = true; btn.textContent = 'กำลังส่ง...';
    try {
      const j = await api('/api/slip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: current.order.id, t: current.token, image: slipData }) });
      current.order = j.order;
      slipData = '';
      $('#slipUpload').classList.add('hidden');
      showOrder();
      $('#slipState').textContent = 'ส่งสลิปเรียบร้อย ร้านจะตรวจสอบและยืนยันให้ค่ะ ✓';
    } catch (ex) { $('#slipError').textContent = ex.message; }
    finally { btn.disabled = false; btn.textContent = 'ส่งสลิป'; }
  });

  $('#copyLink').addEventListener('click', async () => {
    const v = $('#oLink').value;
    try { await navigator.clipboard.writeText(v); } catch { $('#oLink').select(); document.execCommand('copy'); }
    $('#copyLink').textContent = 'คัดลอกแล้ว';
  });
  $('#newOrder').addEventListener('click', () => { try { localStorage.removeItem('lastOrder'); } catch {} });

  async function init() {
    cfg = await api('/api/config');
    if (cfg.contact) { $('#contactLine').textContent = `ติดต่อร้าน: ${cfg.contact}`; $('#contactLine').classList.remove('hidden'); }
    renderProducts(); renderPickup(); updateSummary();
    $('#order').addEventListener('submit', submitOrder);
    const p = new URLSearchParams(location.search);
    const id = p.get('order'), t = p.get('t');
    if (id && t) {
      try { const j = await api(`/api/order?id=${encodeURIComponent(id)}&t=${encodeURIComponent(t)}`); current = { order: j.order, token: t }; showOrder(); return; }
      catch { /* fall through to form */ }
    }
    if (!cfg.ordersOpen) { $('#closed').classList.remove('hidden'); return; }
    $('#order').classList.remove('hidden');
  }
  init().catch(e => { document.querySelector('main').insertAdjacentHTML('afterbegin', `<p class="notice">โหลดหน้าไม่สำเร็จ: ${esc(e.message)} กรุณารีเฟรช</p>`); });
})();
