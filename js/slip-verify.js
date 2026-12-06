// 100% Free client-side Thai PromptPay Slip Mini-QR Reader & Duplicate Fingerprinter.
// Decodes Bank of Thailand Mini-QR (EMVCo TLV) using native BarcodeDetector or free jsQR fallback,
// plus computes SHA-256 image fingerprint so duplicate slips are blocked in Apps Script at 0 baht cost.
(function () {
  'use strict';

  const THAI_BANKS = {
    '002': 'Bangkok Bank (BBL)',
    '004': 'Kasikornbank (KBANK)',
    '006': 'Krungthai Bank (KTB)',
    '011': 'TTB (TMBThanachart)',
    '014': 'Siam Commercial Bank (SCB)',
    '017': 'Citibank',
    '020': 'Standard Chartered',
    '022': 'CIMB Thai',
    '024': 'UOB Thailand',
    '025': 'Bank of Ayudhya (Krungsri)',
    '030': 'Government Savings Bank (GSB)',
    '033': 'GH Bank (GHB)',
    '034': 'BAAC',
    '065': 'Thanachart Bank',
    '066': 'Islamic Bank of Thailand',
    '067': 'TISCO Bank',
    '069': 'Kiatnakin Phatra (KKP)',
    '070': 'ICBC Thai',
    '071': 'Thai Credit Bank',
    '073': 'LH Bank',
    '098': 'SME Bank'
  };

  function parseTLV(str) {
    const out = {};
    let i = 0;
    while (i + 4 <= str.length) {
      const tag = str.substr(i, 2);
      const len = parseInt(str.substr(i + 2, 2), 10);
      if (!Number.isFinite(len) || len < 0 || i + 4 + len > str.length) break;
      out[tag] = str.substr(i + 4, len);
      i += 4 + len;
    }
    return out;
  }

  function parseThaiSlipQr(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const s = raw.trim();
    const top = parseTLV(s);
    // Standard BOT Mini-QR has tag 00 containing nested TLV (00=000001, 01=bankCode, 02=transRef)
    if (!top['00']) return null;
    const sub = parseTLV(top['00']);
    const bankCode = (sub['01'] || '').trim();
    const transRef = (sub['02'] || '').trim();
    if (!bankCode || !transRef || transRef.length < 8) return null;
    return {
      verified: true,
      bankCode,
      bankName: THAI_BANKS[bankCode] || ('Thai Bank (' + bankCode + ')'),
      transRef,
      rawQr: s
    };
  }

  async function hashFile(file) {
    try {
      const buf = await file.arrayBuffer();
      if (window.crypto && crypto.subtle) {
        const digest = await crypto.subtle.digest('SHA-256', buf);
        return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
      }
    } catch (e) { /* ignore */ }
    return 'sz-' + file.size + '-' + (file.lastModified || 0);
  }

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image load failed')); };
      img.src = url;
    });
  }

  async function detectQrTexts(img) {
    const texts = [];
    // 1. Try native BarcodeDetector API (fast, built into Chrome/Edge/Android)
    if (typeof window.BarcodeDetector === 'function') {
      try {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const codes = await detector.detect(img);
        codes.forEach(c => { if (c && c.rawValue) texts.push(c.rawValue); });
      } catch (e) { /* fallback to jsQR */ }
    }
    if (texts.length) return texts;

    // 2. Fallback to free jsQR decoder on multiple scales + bottom-right crop (where Thai bank slips put Mini-QR)
    if (typeof window.jsQR === 'function') {
      const regions = [
        { sx: 0, sy: 0, sw: img.width, sh: img.height, max: 1100 },
        { sx: img.width * 0.45, sy: img.height * 0.45, sw: img.width * 0.55, sh: img.height * 0.55, max: 700 },
        { sx: 0, sy: img.height * 0.55, sw: img.width, sh: img.height * 0.45, max: 800 }
      ];
      for (const r of regions) {
        const scale = Math.min(1, r.max / Math.max(r.sw, r.sh));
        const w = Math.max(1, Math.round(r.sw * scale));
        const h = Math.max(1, Math.round(r.sh * scale));
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const res = window.jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
        if (res && res.data) {
          texts.push(res.data);
          break;
        }
      }
    }
    return texts;
  }

  async function inspectSlip(file) {
    const imageHash = await hashFile(file);
    try {
      const img = await loadImageFromFile(file);
      const texts = await detectQrTexts(img);
      for (const raw of texts) {
        const parsed = parseThaiSlipQr(raw);
        if (parsed) return { ...parsed, imageHash };
      }
      return { verified: false, bankCode: '', bankName: '', transRef: '', rawQr: texts[0] || '', imageHash };
    } catch (e) {
      return { verified: false, bankCode: '', bankName: '', transRef: '', rawQr: '', imageHash };
    }
  }

  window.SlipVerify = { inspectSlip, parseThaiSlipQr, THAI_BANKS };
})();
