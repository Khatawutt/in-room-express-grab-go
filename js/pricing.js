// กฎการคำนวณราคา (ประเทศไทย) — ราคาเมนูเป็นราคา ++ (ยังไม่รวม Service Charge และ VAT)
// 1. subtotal       = ราคาอาหาร/บริการ หลังหักส่วนลด
// 2. service_charge = subtotal × 10% (ยกเว้นตาม SERVICE_CHARGE_WAIVERS)
// 3. vat_base       = subtotal + service_charge
// 4. vat            = vat_base × 7%
// 5. total          = vat_base + vat (+ tip ท้ายสุด ไม่คิด VAT ซ้ำ)
//
// เงินทุกจำนวนคำนวณเป็น "สตางค์" (จำนวนเต็ม) ไม่ใช้ float กับเงิน
// ปัดเศษ 2 ตำแหน่ง (ครึ่งขึ้น) ที่ผลลัพธ์ Service Charge และ VAT
// ต้องตรงกับ pricing_ ใน apps-script/OrderSystem.gs และ printer_bridge.py ทุกตัวเลข
(function (root) {
  'use strict';

  const SERVICE_CHARGE_PERCENT = 10;
  const VAT_PERCENT = 7;
  const PRICING_TIMEZONE = 'Asia/Bangkok';
  // ช่วงยกเว้น Service Charge (นับวันตามเวลาไทย รวมวันแรกและวันสุดท้าย) — ต้องตรงกับ OrderSystem.gs
  const SERVICE_CHARGE_WAIVERS = [
    { from: '2026-12-09', until: '2027-01-31' }
  ];

  function bangkokDateKey(date) {
    const d = date instanceof Date ? date : new Date(date == null ? Date.now() : date);
    return new Intl.DateTimeFormat('en-CA', { timeZone: PRICING_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  }

  // ช่วงยกเว้นที่ครอบคลุมวันนี้ (ไม่มีคืน null)
  function serviceChargeWaiverAt(date) {
    const key = bangkokDateKey(date);
    return SERVICE_CHARGE_WAIVERS.find(w => key >= w.from && key <= w.until) || null;
  }

  // อัตรา Service Charge ที่ใช้ ณ เวลานั้น (0 ระหว่างช่วงยกเว้น)
  function serviceChargePercentAt(date) {
    return serviceChargeWaiverAt(date) ? 0 : SERVICE_CHARGE_PERCENT;
  }

  // แปลงบาท (number หรือ string) เป็นสตางค์ — ใช้สตริงเพื่อไม่ให้ทศนิยม float เพี้ยน
  function toSatang(value) {
    if (value == null || value === '') return 0;
    const text = String(value).replace(/,/g, '').trim();
    const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec(text);
    if (!match) throw new Error('Invalid money value: ' + value);
    const whole = Number(match[2] || '0');
    const fraction = (match[3] || '').padEnd(3, '0');
    let satang = whole * 100 + Number(fraction.slice(0, 2));
    if (Number(fraction[2]) >= 5) satang += 1;
    return match[1] ? -satang : satang;
  }

  // หารแบบปัดครึ่งขึ้น (ROUND_HALF_UP) สำหรับจำนวนเต็มไม่ติดลบ
  function divRoundHalfUp(numerator, denominator) {
    return Math.floor((numerator * 2 + denominator) / (denominator * 2));
  }

  function fromSatang(satang) {
    return satang / 100;
  }

  // คำนวณจากยอดอาหาร (สตางค์) → แยก Service Charge, VAT, ยอดรวม (สตางค์ทั้งหมด)
  // serviceChargePercent: ไม่ส่ง = 10% ตามปกติ, ส่ง 0 = ยกเว้นค่าบริการ
  function breakdownSatang(subtotalSatang, tipSatang, serviceChargePercent) {
    const subtotal = Math.max(0, Math.round(subtotalSatang || 0));
    const tip = Math.max(0, Math.round(tipSatang || 0));
    const scPercent = serviceChargePercent == null ? SERVICE_CHARGE_PERCENT : serviceChargePercent;
    const serviceCharge = divRoundHalfUp(subtotal * scPercent, 100);
    const vatBase = subtotal + serviceCharge;
    const vat = divRoundHalfUp(vatBase * VAT_PERCENT, 100);
    return { subtotal, serviceCharge, serviceChargePercent: scPercent, vatBase, vat, tip, total: vatBase + vat + tip };
  }

  // รับ/คืนค่าเป็นบาท (สำหรับแสดงผลและส่งเข้าระบบ)
  function breakdown(subtotalBaht, tipBaht, serviceChargePercent) {
    const s = breakdownSatang(toSatang(subtotalBaht), toSatang(tipBaht), serviceChargePercent);
    return {
      subtotal: fromSatang(s.subtotal),
      serviceCharge: fromSatang(s.serviceCharge),
      serviceChargePercent: s.serviceChargePercent,
      vatBase: fromSatang(s.vatBase),
      vat: fromSatang(s.vat),
      tip: fromSatang(s.tip),
      total: fromSatang(s.total)
    };
  }

  // ถอด VAT จากราคาที่รวม VAT แล้ว: VAT = ราคารวม × 7 ÷ 107
  function vatFromInclusiveSatang(totalSatang) {
    return divRoundHalfUp(totalSatang * VAT_PERCENT, 100 + VAT_PERCENT);
  }

  // ราคาก่อน VAT = ราคารวม ÷ 1.07
  function exVatFromInclusiveSatang(totalSatang) {
    return totalSatang - vatFromInclusiveSatang(totalSatang);
  }

  // ถอดกลับจากยอดรวม (Service Charge + VAT): subtotal = total ÷ 1.177 (ช่วงยกเว้นค่าบริการ = total ÷ 1.07)
  function subtotalFromTotalSatang(totalSatang, serviceChargePercent) {
    const scPercent = serviceChargePercent == null ? SERVICE_CHARGE_PERCENT : serviceChargePercent;
    return divRoundHalfUp(totalSatang * 10000, (100 + scPercent) * (100 + VAT_PERCENT));
  }

  const api = {
    SERVICE_CHARGE_PERCENT,
    VAT_PERCENT,
    SERVICE_CHARGE_WAIVERS,
    bangkokDateKey,
    serviceChargeWaiverAt,
    serviceChargePercentAt,
    toSatang,
    fromSatang,
    divRoundHalfUp,
    breakdownSatang,
    breakdown,
    vatFromInclusiveSatang,
    exVatFromInclusiveSatang,
    subtotalFromTotalSatang
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Pricing = api;
})(typeof window !== 'undefined' ? window : globalThis);
