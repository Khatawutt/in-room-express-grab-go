// ทดสอบกฎการคำนวณราคา (ราคา ++ : Service Charge 10% + VAT 7%)
// และตรวจว่า js/pricing.js (หน้าลูกค้า) กับ apps-script/OrderSystem.gs (เซิร์ฟเวอร์) ให้ผลตรงกันทุกสตางค์
const fs = require('fs');
const Pricing = require('./js/pricing.js');
const gs = new Function(fs.readFileSync('apps-script/OrderSystem.gs', 'utf8')
  + '\nreturn { pricingBreakdown_, pricingFromTotal_, toSatang_ };')();

let passed = 0, failed = 0;
function check(ok, name) { if (ok) passed++; else { failed++; console.log('FAIL', name); } }

// ตัวอย่างตามกฎ
const b = Pricing.breakdown(259);
check(b.subtotal === 259 && b.serviceCharge === 25.9 && b.vatBase === 284.9 && b.vat === 19.94 && b.total === 304.84, '259 -> 304.84');
check(Pricing.breakdown(100).total === 117.7, '100 x 1.177 = 117.70');
check(Pricing.breakdown(0).total === 0, 'empty cart = 0');
// ปัดครึ่งขึ้นที่ SC และ VAT: 0.05 -> SC 0.005 -> 0.01
const tiny = Pricing.breakdownSatang(5);
check(tiny.serviceCharge === 1 && tiny.vat === 0 && tiny.total === 6, 'half-up rounding on SC');
// ทิปบวกท้ายสุด ไม่คิด VAT ซ้ำ
const tip = Pricing.breakdown(100, 20);
check(tip.vat === 7.7 && tip.total === 137.7, 'tip added last without VAT');
// ถอด VAT จากราคารวม VAT
check(Pricing.vatFromInclusiveSatang(10700) === 700 && Pricing.exVatFromInclusiveSatang(10700) === 10000, 'VAT = total x 7 / 107');
// ถอดกลับ subtotal จากยอดรวม
check(Pricing.subtotalFromTotalSatang(11770) === 10000 && Pricing.subtotalFromTotalSatang(30484) === 25900, 'subtotal = total / 1.177');
// ไม่ใช้ float กับเงิน
check(Pricing.toSatang(0.1 + 0.2) === 30 && Pricing.toSatang('1,234.50') === 123450 && Pricing.toSatang('19.945') === 1995, 'money parsing');
check(Pricing.toSatang(259) * 3 === 77700, 'qty math in satang');

// เทียบหน้าลูกค้า vs เซิร์ฟเวอร์ ทุกยอดตั้งแต่ 0 ถึง 20,000.00 บาท
let mismatch = 0, reverseOff = 0;
for (let satang = 0; satang <= 2000000; satang++) {
  const js = Pricing.breakdownSatang(satang), server = gs.pricingBreakdown_(satang);
  if (js.serviceCharge !== server.serviceCharge || js.vat !== server.vat || js.total !== server.total) mismatch++;
  // ถอดกลับจากยอดรวมต้องได้ subtotal เดิม (คลาดได้ไม่เกิน 1 สตางค์จากการปัด)
  if (satang % 97 === 0 && Math.abs(gs.pricingFromTotal_(js.total).subtotal - satang) > 1) reverseOff++;
}
check(mismatch === 0, 'client and server agree on every amount 0-20,000 THB (' + mismatch + ' mismatches)');
check(reverseOff === 0, 'reverse from total recovers subtotal within 1 satang');
check(['0.1', '259', '1,234.565', '-5.5', 304.84].every(v => Pricing.toSatang(v) === gs.toSatang_(v)), 'client and server parse money the same');

console.log(passed + ' passed, ' + failed + ' failed');
if (failed) process.exitCode = 1;
