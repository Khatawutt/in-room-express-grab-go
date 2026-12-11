import { get, del } from '@vercel/blob';
import { isAdmin, loadAllOrders, loadOrder, saveOrder, readJsonBody, send, bkkNow } from '../lib/shared.js';

const PAY_TH = { unpaid: 'ยังไม่ชำระ', slip_uploaded: 'แนบสลิปแล้ว รอตรวจ', paid: 'ชำระแล้ว', cancelled: 'ยกเลิก' };
const fmtPhone = p => { const d = String(p || '').replace(/^\+?66/, '0'); return d.length === 10 ? `${d.slice(0,3)}-${d.slice(3,6)}-${d.slice(6)}` : d.length === 9 ? `${d.slice(0,2)}-${d.slice(2,5)}-${d.slice(5)}` : d; };
const csvCell = v => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export default async function handler(req, res) {
  if (!isAdmin(req)) return send(res, 401, { error: 'unauthorized' });
  const url = new URL(req.url, 'http://x');
  const action = url.searchParams.get('action') || 'list';
  try {
    if (req.method === 'POST') {
      const b = await readJsonBody(req, 32 * 1024);
      const o = await loadOrder(b.id);
      if (!o) return send(res, 404, { error: 'not found' });
      if (b.delete === true) {
        await del([`orders/${o.id}.json`, ...(o.slipPath ? [o.slipPath] : [])]);
        return send(res, 200, { deleted: o.id });
      }
      if (b.paymentStatus && PAY_TH[b.paymentStatus]) o.paymentStatus = b.paymentStatus;
      if (typeof b.status === 'string') o.status = b.status.slice(0, 60);
      if (typeof b.adminNote === 'string') o.adminNote = b.adminNote.slice(0, 500);
      o.updatedAt = bkkNow();
      await saveOrder(o);
      return send(res, 200, { order: o });
    }
    if (action === 'slip') {
      const o = await loadOrder(url.searchParams.get('id'));
      if (!o || !o.slipPath) { res.statusCode = 404; return res.end('no slip'); }
      const r = await get(o.slipPath, { access: 'private' });
      if (!r || r.statusCode !== 200) { res.statusCode = 404; return res.end('no slip'); }
      res.setHeader('Content-Type', r.blob.contentType || 'image/jpeg');
      res.setHeader('Cache-Control', 'private, no-store');
      const reader = r.stream.getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; res.write(Buffer.from(value)); }
      return res.end();
    }
    const orders = await loadAllOrders();
    if (action === 'csv') {
      const base = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
      const key = encodeURIComponent(url.searchParams.get('key'));
      const head = ['เลขที่ออเดอร์', 'วันเวลาสั่ง', 'ชื่อ', 'เบอร์โทร', 'LINE', 'เซ็ตเดิม 1 (กล่อง)', 'เซ็ตเดิม 2 (กล่อง)', 'ยอดรวม (บาท)', 'วันรับ', 'ช่วงเวลารับ', 'สาขารับ', 'สถานะชำระเงิน', 'สถานะ', 'สลิป', 'หมายเหตุลูกค้า', 'หมายเหตุร้าน', 'เซ็ต 1 (2026)', 'เซ็ต 2 (2026)', 'เซ็ต 3 (2026)'];
      const rows = orders.map(o => {
        const q = id => (o.items.find(i => i.id === id) || {}).qty || 0;
        return [o.id, o.createdAt, o.name, fmtPhone(o.phone), o.line, q('set1'), q('set2'), o.total, o.pickupDate, o.pickupSlot, o.branchName || '',
          PAY_TH[o.paymentStatus] || o.paymentStatus, o.status,
          o.slipPath ? `${base}/api/admin?action=slip&id=${o.id}&key=${key}` : '', o.note, o.adminNote,
          q('xmas26-set1'), q('xmas26-set2'), q('xmas26-set3')];
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.end([head, ...rows].map(r => r.map(csvCell).join(',')).join('\n'));
    }
    return send(res, 200, { orders });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: String(e.message || e) });
  }
}
