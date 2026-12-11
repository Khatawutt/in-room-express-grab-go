import { PRODUCTS, BRANCHES, slotFitsBranch, getConfig, newOrderId, rand, bkkNow, saveOrder, loadOrder, customerView, readJsonBody, send, safeEqual } from '../lib/shared.js';

const clean = (s, n = 200) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const url = new URL(req.url, 'http://x');
      const o = await loadOrder(url.searchParams.get('id'));
      if (!o || !safeEqual(url.searchParams.get('t'), o.token)) return send(res, 404, { error: 'ไม่พบคำสั่งซื้อ' });
      return send(res, 200, { order: customerView(o) });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' });

    const cfg = getConfig();
    if (!cfg.ordersOpen) return send(res, 403, { error: 'ขณะนี้ปิดรับพรีออเดอร์แล้ว' });
    const b = await readJsonBody(req, 64 * 1024);
    if (b.website) return send(res, 400, { error: 'invalid' }); // honeypot

    const name = clean(b.name, 100);
    const phone = clean(b.phone, 20).replace(/[^0-9+]/g, '');
    const line = clean(b.line, 60);
    const note = clean(b.note, 500);
    const pickupDate = clean(b.pickupDate, 10);
    const pickupSlot = clean(b.pickupSlot, 40);

    if (!name) return send(res, 400, { error: 'กรุณากรอกชื่อ' });
    if (!/^(\+?66|0)\d{8,9}$/.test(phone)) return send(res, 400, { error: 'กรุณากรอกเบอร์โทรให้ถูกต้อง' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pickupDate) || pickupDate < cfg.pickupStart || pickupDate > cfg.pickupEnd)
      return send(res, 400, { error: 'กรุณาเลือกวันรับสินค้าในช่วงที่กำหนด' });
    if ((b.fulfillment || 'pickup') !== 'pickup') return send(res, 400, { error: 'ตอนนี้เปิดเฉพาะการรับที่สาขา (การจัดส่งยังไม่เปิดใช้งาน)' });
    const branch = BRANCHES.find(x => x.id === b.branch);
    if (!branch) return send(res, 400, { error: 'กรุณาเลือกสาขาที่จะรับสินค้า' });
    if (!cfg.pickupSlots.includes(pickupSlot)) return send(res, 400, { error: 'กรุณาเลือกช่วงเวลารับสินค้า' });
    if (!slotFitsBranch(pickupSlot, branch)) return send(res, 400, { error: `ช่วงเวลานี้สาขา ${branch.name} ยังไม่เปิด กรุณาเลือกช่วงเวลาอื่น` });

    const items = [];
    for (const p of PRODUCTS) {
      const q = Math.max(0, Math.min(50, parseInt(b.qty?.[p.id], 10) || 0));
      if (q) items.push({ id: p.id, name: p.name, price: p.price, qty: q, subtotal: p.price * q });
    }
    if (!items.length) return send(res, 400, { error: 'กรุณาเลือกสินค้าอย่างน้อย 1 กล่อง' });
    const total = items.reduce((s, i) => s + i.subtotal, 0);

    const order = {
      id: newOrderId(),
      token: rand(12),
      createdAt: bkkNow(),
      name, phone, line, note,
      fulfillment: 'pickup', branchId: branch.id, branchName: branch.name,
      pickupDate, pickupSlot,
      items, total,
      status: 'รอชำระเงิน',
      paymentStatus: 'unpaid',
      slipPath: '', slipUploadedAt: '',
      adminNote: ''
    };
    await saveOrder(order);
    return send(res, 200, { order: customerView(order), token: order.token });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'ระบบขัดข้อง กรุณาลองใหม่อีกครั้ง' });
  }
}
