import { put } from '@vercel/blob';
import { loadOrder, saveOrder, customerView, readJsonBody, send, safeEqual, rand, bkkNow } from '../lib/shared.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' });
    const b = await readJsonBody(req, 4.4 * 1024 * 1024);
    const o = await loadOrder(b.id);
    if (!o || !safeEqual(b.t, o.token)) return send(res, 404, { error: 'ไม่พบคำสั่งซื้อ' });
    const m = /^data:(image\/(jpeg|png|webp));base64,(.+)$/.exec(b.image || '');
    if (!m) return send(res, 400, { error: 'กรุณาแนบไฟล์รูปสลิป (JPG/PNG)' });
    const buf = Buffer.from(m[3], 'base64');
    if (buf.length > 3.2 * 1024 * 1024) return send(res, 400, { error: 'ไฟล์ใหญ่เกินไป' });
    const ext = m[2] === 'jpeg' ? 'jpg' : m[2];
    const path = `slips/${o.id}-${rand(4)}.${ext}`;
    await put(path, buf, { access: 'private', contentType: m[1], addRandomSuffix: false });
    o.slipPath = path;
    o.slipUploadedAt = bkkNow();
    if (o.paymentStatus !== 'paid') { o.paymentStatus = 'slip_uploaded'; o.status = 'แนบสลิปแล้ว รอตรวจสอบ'; }
    await saveOrder(o);
    return send(res, 200, { order: customerView(o) });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'อัปโหลดไม่สำเร็จ กรุณาลองใหม่' });
  }
}
