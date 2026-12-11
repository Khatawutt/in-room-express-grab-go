import crypto from 'node:crypto';
import { put, list, get } from '@vercel/blob';

export const PRODUCTS = [
  {
    id: 'xmas26-set1',
    name: 'Christmas Gift Set 1',
    nameTh: 'เซ็ตที่ 1 · คุกกี้คริสต์มาส',
    price: 250,
    img: '/img/christmas-set1-2026.png',
    items: ['Butter cookies with fondant 6 ชิ้น']
  },
  {
    id: 'xmas26-set2',
    name: 'Christmas Gift Set 2',
    nameTh: 'เซ็ตที่ 2 · คุกกี้คริสต์มาส',
    price: 550,
    img: '/img/christmas-set2-2026.png',
    items: [
      'Red Velvet soft cookies 2 ชิ้น',
      'Gingerbread cookies 6 ชิ้น',
      'Italian mixed fruits soft cookies 3 ชิ้น',
      'Chocolate chip with oat 3 ชิ้น',
      'Dark chocolate with raspberry 3 ชิ้น'
    ]
  },
  {
    id: 'xmas26-set3',
    name: 'Christmas Gift Set 3',
    nameTh: 'เซ็ตที่ 3 · ฟรุตเค้ก & คุกกี้คริสต์มาส',
    price: 750,
    img: '/img/christmas-set3-2026.png',
    items: [
      'Italian mixed fruit cake 1/2 ปอนด์',
      'Butter cookies with fondant 6 ชิ้น'
    ]
  }
];

export const BRANCHES = [
  {
    id: 'garden',
    name: 'Mana Garden',
    address: '39 Soi Rom Ruen, Thawi Watthana',
    hours: 'เปิดทุกวัน 10:00–22:00',
    openHour: 10,
    closeHour: 22,
    mapUrl: 'https://maps.app.goo.gl/PNjnbvfe8PGKFaYZ7'
  },
  {
    id: 'ratchayothin',
    name: 'Mana Ratchayothin',
    address: '',
    hours: 'เปิดทุกวัน 11:00–22:00',
    openHour: 11,
    closeHour: 22,
    mapUrl: 'https://maps.app.goo.gl/tUVDUwBTAYEKbpPp9'
  }
];

export function slotFitsBranch(slot, branch) {
  const m = /^(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/.exec(slot || '');
  if (!m || !branch) return false;
  const start = +m[1] + +m[2] / 60, end = +m[3] + +m[4] / 60;
  return start >= branch.openHour && end <= branch.closeHour;
}

const DEFAULT_SLOTS = ['10:00–12:00', '13:00–15:00', '15:00–18:00'];

export function getConfig() {
  const env = process.env;
  const promptpayId = (env.PROMPTPAY_ID || '').replace(/[^0-9]/g, '');
  return {
    pickupStart: env.PICKUP_START || '2026-12-01',
    pickupEnd: env.PICKUP_END || '2026-12-25',
    pickupSlots: env.PICKUP_SLOTS ? env.PICKUP_SLOTS.split('|').map(s => s.trim()).filter(Boolean) : DEFAULT_SLOTS,
    pickupLocation: env.PICKUP_LOCATION || '',
    contact: env.SHOP_CONTACT || '',
    promptpayEnabled: promptpayId.length >= 10,
    promptpayName: env.PROMPTPAY_NAME || '',
    bankInfo: env.BANK_INFO || '',
    ordersOpen: env.ORDERS_OPEN !== 'false'
  };
}

export function publicConfig() {
  const c = getConfig();
  return { ...c, products: PRODUCTS, branches: BRANCHES };
}

export function rand(n = 8) {
  return crypto.randomBytes(n).toString('hex');
}

export function newOrderId() {
  const d = new Date(Date.now() + 7 * 3600 * 1000); // Asia/Bangkok
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, '');
  const code = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 4);
  return `XM${ymd}-${code}`;
}

export function bkkNow() {
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

export function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function isAdmin(req) {
  const key = process.env.ADMIN_KEY;
  if (!key) return false;
  const url = new URL(req.url, 'http://x');
  const given = url.searchParams.get('key') || req.headers['x-admin-key'];
  return safeEqual(given, key);
}

export async function readJsonBody(req, limit = 6 * 1024 * 1024) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new Error('payload too large');
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

export function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

// ---------- storage (private Vercel Blob) ----------
const orderPath = id => `orders/${id}.json`;

export async function saveOrder(order) {
  await put(orderPath(order.id), JSON.stringify(order), {
    access: 'private',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true
  });
}

async function streamToString(stream) {
  const reader = stream.getReader();
  const parts = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(Buffer.from(value));
  }
  return Buffer.concat(parts).toString('utf8');
}

export async function loadOrder(id) {
  if (!/^XM\d{6}-[0-9A-F]{4}$/.test(id || '')) return null;
  const r = await get(orderPath(id), { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return JSON.parse(await streamToString(r.stream));
}

export async function loadAllOrders() {
  const blobs = [];
  let cursor;
  do {
    const page = await list({ prefix: 'orders/', cursor, limit: 1000 });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  const out = [];
  const batch = 20;
  for (let i = 0; i < blobs.length; i += batch) {
    const chunk = await Promise.all(blobs.slice(i, i + batch).map(async b => {
      try {
        const r = await get(b.pathname, { access: 'private', useCache: false });
        if (!r || r.statusCode !== 200) return null;
        return JSON.parse(await streamToString(r.stream));
      } catch { return null; }
    }));
    out.push(...chunk.filter(Boolean));
  }
  out.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  return out;
}

export function customerView(o) {
  const { token, adminNote, ...rest } = o;
  return { ...rest, hasSlip: !!o.slipPath };
}

// ---------- PromptPay (EMVCo / Thai QR) ----------
function tlv(id, value) {
  return id + String(value.length).padStart(2, '0') + value;
}
function crc16(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
export function promptpayPayload(id, amount) {
  const target = String(id).replace(/[^0-9]/g, '');
  let acc;
  if (target.length >= 15) acc = tlv('03', target); // e-wallet
  else if (target.length >= 13) acc = tlv('02', target); // national ID / tax ID
  else acc = tlv('01', ('0000000000000' + target.replace(/^0/, '66')).slice(-13)); // mobile
  const merchant = tlv('29', tlv('00', 'A000000677010111') + acc);
  let p = tlv('00', '01') + tlv('01', amount ? '12' : '11') + merchant + tlv('58', 'TH') + tlv('53', '764');
  if (amount) p += tlv('54', Number(amount).toFixed(2));
  p += '6304';
  return p + crc16(p);
}
