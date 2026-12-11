import QRCode from 'qrcode';
import { getConfig, loadOrder, promptpayPayload, safeEqual } from '../lib/shared.js';

export default async function handler(req, res) {
  const cfg = getConfig();
  const url = new URL(req.url, 'http://x');
  if (!cfg.promptpayEnabled) { res.statusCode = 404; return res.end('PromptPay not configured'); }
  const o = await loadOrder(url.searchParams.get('id'));
  if (!o || !safeEqual(url.searchParams.get('t'), o.token)) { res.statusCode = 404; return res.end('not found'); }
  const payload = promptpayPayload(process.env.PROMPTPAY_ID, o.total);
  const png = await QRCode.toBuffer(payload, { type: 'png', width: 480, margin: 2, errorCorrectionLevel: 'M' });
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'no-store');
  res.end(png);
}
