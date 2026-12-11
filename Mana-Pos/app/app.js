const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const dialogContent = dialog.querySelector('.dialog-content');
const toast = document.querySelector('#toast');
const PATHS = { summary: '/th/summary', login: '/th/login', forgot: '/th/forgotpassword' };
const pages = [
  { id: 'crm', label: 'สมาชิกและการสะสมแต้ม', en: 'CRM', icon: '♙' },
  { id: 'overview', label: 'รายงานสรุป', en: 'Overview', icon: '▦' },
  { id: 'tax', label: 'ภาษี', en: 'Tax', icon: '％' },
  { id: 'sales', label: 'การขาย', en: 'Sales', icon: '↗' },
  { id: 'menu', label: 'รายละเอียดสินค้า', en: 'Menu & Items', icon: '▤' },
  { id: 'inventory', label: 'สินค้าคงคลัง', en: 'Inventory', icon: '▧' },
  { id: 'customers', label: 'ลูกค้า', en: 'Customers', icon: '♧' },
  { id: 'shifts', label: 'รอบการขาย', en: 'Shifts', icon: '◷' },
  { id: 'promotions', label: 'โปรโมชั่น', en: 'Promotions', icon: '✳' },
  { id: 'vouchers', label: 'Voucher', en: 'Voucher', icon: '◇' },
  { id: 'staff', label: 'พนักงาน', en: 'Staff', icon: '♙' },
  { id: 'reservations', label: 'โต๊ะ และการจองโต๊ะ', en: 'Tables & Reservations', icon: '▦' }
];
const NAV_GROUPS = [
  { id: 'reports', th: 'รายงาน', en: 'Reports', pages: ['overview', 'sales', 'tax', 'shifts'] },
  { id: 'products', th: 'สินค้า', en: 'Products', pages: ['menu', 'inventory'] },
  { id: 'customers', th: 'ลูกค้าและการตลาด', en: 'Customers & marketing', pages: ['crm', 'customers', 'promotions', 'vouchers'] },
  { id: 'store', th: 'ร้านและพนักงาน', en: 'Store & staff', pages: ['staff', 'reservations'] }
];
function renderNav() {
  const open = state.navOpen || {};
  return NAV_GROUPS.map(group => {
    const isOpen = open[group.id] !== false || group.pages.includes(state.view);
    const items = group.pages.map(id => pages.find(page => page.id === id)).filter(Boolean);
    return `<div class="nav-group ${isOpen ? '' : 'closed'}"><button class="nav-group-head" data-nav-group="${group.id}" aria-expanded="${isOpen}"><span>${esc(L(group.th, group.en))}</span><span class="nav-caret" aria-hidden="true">▾</span></button><div class="nav-items">${items.map(item => `<button class="nav-item ${state.view === item.id ? 'active' : ''}" data-page="${item.id}" title="${esc(pageLabel(item.id))}"><span class="nav-icon">${item.icon}</span><span class="nav-label">${esc(pageLabel(item.id))}</span></button>`).join('')}</div></div>`;
  }).join('');
}
const seedMenu = [
  { id: 'm1', name: 'ข้าวกะเพราไก่', category: 'อาหารจานหลัก', price: 89, detail: 'เผ็ดระดับปกติ', active: true },
  { id: 'm2', name: 'ข้าวผัดกุ้ง', category: 'อาหารจานหลัก', price: 129, detail: 'ข้าวหอมมะลิ', active: true },
  { id: 'm3', name: 'ต้มยำกุ้ง', category: 'อาหารจานหลัก', price: 189, detail: 'รสจัดจ้าน', active: true },
  { id: 'm4', name: 'ไก่ทอดสมุนไพร', category: 'ของทานเล่น', price: 119, detail: 'กรอบนอกนุ่มใน', active: true },
  { id: 'm5', name: 'ปอเปี๊ยะทอด', category: 'ของทานเล่น', price: 79, detail: 'เสิร์ฟพร้อมน้ำจิ้ม', active: true },
  { id: 'm6', name: 'ชาไทยเย็น', category: 'เครื่องดื่ม', price: 65, detail: 'หวานปกติ', active: true },
  { id: 'm7', name: 'น้ำมะนาวโซดา', category: 'เครื่องดื่ม', price: 55, detail: 'สดชื่น', active: true },
  { id: 'm8', name: 'ข้าวเหนียวมะม่วง', category: 'ของหวาน', price: 99, detail: 'มะม่วงตามฤดูกาล', active: true }
];
const seedTables = Array.from({ length: 12 }, (_, index) => ({
  id: `T${index + 1}`, name: `โต๊ะ ${String(index + 1).padStart(2, '0')}`,
  zone: index < 8 ? 'โซนในร้าน' : 'โซนด้านนอก',
  status: [2, 5].includes(index) ? 'occupied' : index === 8 ? 'reserved' : index === 10 ? 'bill' : 'available',
  seats: index % 3 === 0 ? 4 : 2
}));
const seedData = {
  crm: [{ name: 'สมาชิกใหม่เดือนนี้', detail: '184 คน', value: 'เพิ่มขึ้น 12%' }, { name: 'คะแนนที่ใช้ไป', detail: '12,450 แต้ม', value: 'เดือนนี้' }],
  tax: [{ name: 'ภาษีมูลค่าเพิ่ม', detail: 'VAT', value: '7%' }, { name: 'เลขประจำตัวผู้เสียภาษี', detail: 'สำนักงานใหญ่', value: '00000' }],
  sales: [{ name: 'รายงานยอดขาย', detail: 'วันนี้', value: 'ดูรายงาน' }],
  inventory: [{ name: 'ข้าวหอมมะลิ', detail: 'วัตถุดิบ', value: '24 กก.' }, { name: 'อกไก่', detail: 'วัตถุดิบ', value: '18 กก.' }, { name: 'ชาไทย', detail: 'วัตถุดิบ', value: '6 กก.' }],
  customers: [{ name: 'คุณพิมพ์', detail: 'สมาชิก', value: '081-234-5678' }, { name: 'คุณกิตติ', detail: 'ทั่วไป', value: '—' }],
  shifts: [{ name: 'รอบเช้า', detail: '08:00 – 16:00', value: 'เปิด' }, { name: 'รอบเย็น', detail: '16:00 – 23:00', value: 'รอเปิด' }],
  promotions: [{ name: 'ส่วนลดมื้อกลางวัน', detail: 'ลด 10%', value: 'ใช้งาน' }],
  vouchers: [{ name: 'SAVE10', detail: 'ส่วนลด 10%', value: 'ใช้งาน' }, { name: 'WELCOME', detail: 'ลด ฿100', value: 'ใช้งาน' }],
  staff: [{ name: 'คุณมินตรา', detail: 'ผู้จัดการ', value: 'ใช้งาน' }, { name: 'คุณธนา', detail: 'พนักงานขาย', value: 'ใช้งาน' }],
  reservations: [{ name: 'โต๊ะ 09', detail: '19:00 · 4 ท่าน', value: 'ยืนยันแล้ว' }]
};
const L = (th, en) => (state?.lang === 'en' ? en : th);
const SEED_MEMBERS = [
  { id: 'mem1', name: 'คุณพิมพ์ชนก', phone: '0812345678', points: 420, visits: 12, spent: 10480, joined: '2026-03-14', lastVisit: '2026-12-02' },
  { id: 'mem2', name: 'คุณกิตติพัฒน์', phone: '0898765432', points: 85, visits: 3, spent: 2150, joined: '2026-12-02', lastVisit: '2026-12-06' },
  { id: 'mem3', name: 'คุณอรอุมา', phone: '0861112222', points: 1250, visits: 31, spent: 31600, joined: '2025-12-20', lastVisit: '2026-12-09' }
];
const BRANCHES = ['MANA Ratchayothin', 'MANA Garden (Thawi Watthana)'];
function isoDate(date = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
function initialState() {
  return {
    view: 'overview', lang: 'th', sidebarOpen: false, groupOpen: true,
    branches: BRANCHES, selectedBranches: [BRANCHES[0]], posBranch: BRANCHES[0],
    startDate: isoDate(), endDate: isoDate(), managementSearch: '', managementFilter: 'all',
    menu: seedMenu, tables: seedTables, orders: {}, bills: [], members: SEED_MEMBERS.map(member => ({ ...member })), redeemPoints: false, crmSearch: '',
    records: Object.fromEntries(Object.entries(seedData).map(([key, rows]) => [key, rows.map((row, i) => ({ ...row, id: `${key}-${i + 1}` }))])),
    posScreen: 'tables', selectedZone: 'ทั้งหมด', activeOrderId: '', category: 'ทั้งหมด', menuSearch: '',
    voucher: '', memberPhone: '', payment: 'cash', cashReceived: 0, splitCount: 1,
    chartMode: 'close', appliedDate: true, toastTimer: null
  };
}
function migrateBill(bill) {
  const date = bill.date || isoDate();
  const createdAt = bill.createdAt || new Date(`${date}T12:00:00`).getTime();
  return { ...bill, branch: BRANCHES.includes(bill.branch) ? bill.branch : BRANCHES[0], date, rounding: bill.rounding || 0,
    createdAt, openedAt: bill.openedAt || createdAt, status: ['paid', 'refund', 'void'].includes(bill.status) ? bill.status : 'paid',
    items: Array.isArray(bill.items) ? bill.items : [] };
}
const STORAGE_KEY = 'restaurant-pos-state-v1';
// Data every screen shares; view state (current page, open order, filters) stays per tab.
const SHARED_KEYS = ['menu', 'tables', 'orders', 'bills', 'records', 'members'];
function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return initialState();
    const parsed = JSON.parse(saved);
    const fresh = initialState();
    const selected = Array.isArray(parsed.selectedBranches) ? parsed.selectedBranches.filter(b => BRANCHES.includes(b)) : [];
    return { ...fresh, ...parsed, menu: Array.isArray(parsed.menu) ? parsed.menu : fresh.menu,
      branches: BRANCHES,
      selectedBranches: selected.length ? selected : fresh.selectedBranches,
      posBranch: BRANCHES.includes(parsed.posBranch) ? parsed.posBranch : fresh.posBranch,
      tables: Array.isArray(parsed.tables) ? parsed.tables : fresh.tables,
      members: Array.isArray(parsed.members) ? parsed.members : fresh.members,
      orders: parsed.orders && typeof parsed.orders === 'object' ? parsed.orders : {},
      // Bills saved before branches/dates were recorded are treated as today's sales at the first branch.
      bills: Array.isArray(parsed.bills) ? parsed.bills.map(migrateBill) : [],
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : fresh.records };
  } catch (error) {
    console.error('Unable to restore the saved restaurant data.', error);
    return initialState();
  }
}
let state = loadState();
let toastTimeout;
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch (error) { console.error('Unable to save restaurant data.', error); showToast('บันทึกข้อมูลไม่สำเร็จ กรุณาตรวจสอบพื้นที่จัดเก็บ'); }
}
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch]); }
function money(value) { return new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', maximumFractionDigits: 2 }).format(Number(value) || 0); }
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('show'), 2600);
}
function go(path) { history.pushState({}, '', path); state.sidebarOpen = false; render(); }
function currentRoute() { return location.pathname.replace(/\/$/, '') || '/'; }
function render() {
  const route = currentRoute();
  if (route.endsWith('/forgotpassword')) return renderForgot();
  if (route === '/' || route.endsWith('/login')) return renderLogin();
  renderApp();
}
const BRAND = { name: 'Mana Restaurant POS', mark: '/assets/mana-mark-gold.png', logo: '/assets/mana-group-gold.png' };
function authBrand() { return `<div class="auth-brand"><img class="auth-logo" src="${BRAND.logo}" alt="MANA Group" width="536" height="468"><div class="auth-product">Restaurant POS</div></div>`; }
function renderLogin() {
  app.innerHTML = `<main class="auth-page auth-login">${authBrand()}<form class="auth-form" id="login-form"><input type="hidden" name="redirectUri" value=""><button type="submit" class="sr-only" aria-label="ส่งแบบฟอร์มเข้าสู่ระบบ" aria-hidden="true" tabindex="-1"></button><label class="sr-only" for="email">อีเมล</label><input class="auth-input" id="email" name="email" type="email" autocomplete="username" placeholder="อีเมล" required><label class="sr-only" for="password">รหัสผ่าน</label><input class="auth-input" id="password" name="password" type="password" autocomplete="current-password" placeholder="รหัสผ่าน" required><div class="auth-message" id="auth-message" aria-live="polite"></div><a class="auth-forgot-link" href="${PATHS.forgot}">ลืมรหัสผ่าน?</a><div class="auth-security-placeholder" aria-hidden="true"></div><button class="auth-submit" type="submit">เข้าสู่ระบบ</button></form><div class="auth-form"><div class="auth-or">หรือ</div><button class="auth-secondary" type="button" data-action="demo-login">เข้าสู่ระบบด้วยบัญชีร้านค้า</button></div><footer class="auth-footer">© 2023 MANA Group</footer></main>`;
}
function renderForgot() {
  app.innerHTML = `<main class="auth-page auth-forgot">${authBrand()}<form class="auth-form" id="forgot-form"><button type="submit" class="sr-only" aria-label="ส่งคำขอรีเซ็ตรหัสผ่าน" aria-hidden="true" tabindex="-1"></button><label class="sr-only" for="email">อีเมล</label><input class="auth-input" id="email" name="email" type="email" autocomplete="email" placeholder="อีเมล" required><div class="auth-message" id="auth-message" aria-live="polite"></div><button class="auth-submit" type="submit">ส่งลิงก์รีเซ็ตรหัสผ่าน</button><a class="auth-back" href="${PATHS.login}">เข้าสู่ระบบ</a></form><footer class="auth-footer">© 2023 MANA Group</footer></main>`;
}
const pageLabel = id => { const item = pages.find(page => page.id === id); return item ? (state.lang === 'en' ? item.en : item.label) : 'รายงานสรุป'; };
function renderApp() {
  const isPos = state.view === 'pos';
  const title = isPos ? `${L('หน้าขาย', 'POS')} · ${state.posScreen === 'tables' ? L('ผังโต๊ะ', 'Floor plan') : state.posScreen === 'order' ? L('สั่งอาหาร', 'Order') : L('ชำระเงิน', 'Payment')}` : pageLabel(state.view);
  document.documentElement.lang = state.lang === 'en' ? 'en' : 'th';
  app.innerHTML = `<div class="app-shell"><aside class="sidebar ${state.sidebarOpen ? 'open' : ''}"><div class="brand"><img class="brand-logo" src="${BRAND.mark}" alt="MANA" width="256" height="221"><span class="brand-label"><span class="brand-name">MANA</span><span class="brand-sub">Restaurant POS</span></span></div><div class="profile"><div class="avatar">ม</div><div class="profile-copy"><div class="profile-name">${L('ผู้จัดการร้าน', 'Store manager')}</div><div class="profile-role">${L('ผู้ดูแลระบบ', 'Administrator')}</div></div></div><nav class="side-nav" aria-label="${L('เมนูหลัก', 'Main menu')}">${renderNav()}</nav><div class="side-bottom"><span class="language-label">${L('ภาษา', 'Language')}</span><div class="language-switch"><button data-lang="th" class="${state.lang === 'th' ? 'selected' : ''}">ไทย</button><button data-lang="en" class="${state.lang === 'en' ? 'selected' : ''}">EN</button></div></div></aside><main class="main-area"><header class="topbar"><button class="mobile-menu" data-action="toggle-sidebar" aria-label="${L('เปิดเมนู', 'Open menu')}">☰</button><div class="page-title">${esc(title)}</div><button class="btn btn-primary btn-small" data-action="open-pos">▣ <span>${L('สลับไปหน้าขาย', 'Switch to POS')}</span></button><div class="top-controls"><details class="branch-control"><summary class="control-box">${L('สาขา', 'Branches')} (${state.selectedBranches.length}) ▾</summary><div class="branch-list">${state.branches.map(branch => `<label><input type="checkbox" data-branch="${esc(branch)}" ${state.selectedBranches.includes(branch) ? 'checked' : ''}>${esc(branch)}</label>`).join('')}</div></details><div class="date-range"><input class="control-box" type="date" aria-label="${L('วันที่เริ่มต้น', 'Start date')}" value="${esc(state.startDate)}" data-date="start"><span>–</span><input class="control-box" type="date" aria-label="${L('วันที่สิ้นสุด', 'End date')}" value="${esc(state.endDate)}" data-date="end"><button class="btn btn-small" data-action="apply-date">${L('ตกลง', 'Apply')}</button></div></div></header><section class="page-content">${isPos ? renderPos() : state.view === 'overview' ? renderDashboard() : state.view === 'sales' ? renderSales() : state.view === 'crm' ? renderCRM() : renderManagement(state.view)}</section></main></div>`;
}
// ---- Dashboard data: mock history per branch/day plus the real bills closed at the POS ----
const MOCK_DAY = { gross: 32450, discount: 950, service: 1800, tax: 2077, delivery: 380, cash: 9650, dineIn: 18, takeaway: 6, deliveryBills: 4, refund: 590, refundBills: 2, destroy: 320, destroyBills: 1 };
// Weekends are busier than early weekdays (index = Date#getDay, Sunday first).
const WEEKDAY_WEIGHT = [1.25, 0.85, 0.85, 0.9, 0.95, 1.1, 1.3];
const TYPE_META = [['dineIn', '#f45e28'], ['takeaway', '#2da8ed'], ['delivery', '#0ab356']].map(([type, color]) => [type, null, color]);
// Two-hour slots across opening hours, plus catch-alls so no real bill is dropped.
const TIME_SLOTS = [
  { label: 'ก่อน 10', en: 'Before 10', from: 0, to: 10, open: 0, close: 0 },
  { label: '10–12', from: 10, to: 12, open: 0.14, close: 0.08 },
  { label: '12–14', from: 12, to: 14, open: 0.26, close: 0.24 },
  { label: '14–16', from: 14, to: 16, open: 0.1, close: 0.12 },
  { label: '16–18', from: 16, to: 18, open: 0.16, close: 0.12 },
  { label: '18–20', from: 18, to: 20, open: 0.24, close: 0.26 },
  { label: '20–22', from: 20, to: 22, open: 0.1, close: 0.18 },
  { label: 'หลัง 22', en: 'After 22', from: 22, to: 24, open: 0, close: 0 }
];
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0]; // Monday first, as on Thai calendars
function datesInRange(start, end) {
  const dates = [];
  const day = new Date(`${start}T00:00:00`);
  const last = new Date(`${end}T00:00:00`);
  while (day <= last && dates.length <= 366) { dates.push(isoDate(day)); day.setDate(day.getDate() + 1); }
  return dates;
}
function shiftDays(iso, days) { const day = new Date(`${iso}T00:00:00`); day.setDate(day.getDate() + days); return isoDate(day); }
function activeBranches() { return state.selectedBranches.length ? state.selectedBranches : state.branches; }
// Deterministic 0.7–1.3 multiplier so each branch/day has its own but stable mock figures.
function mockFactor(key) {
  let hash = 2166136261;
  for (const ch of key) { hash ^= ch.codePointAt(0); hash = Math.imul(hash, 16777619); }
  return 0.7 + ((hash >>> 0) % 601) / 1000;
}
function mockTotals(dates) {
  const totals = Object.fromEntries(Object.keys(MOCK_DAY).map(key => [key, 0]));
  const today = isoDate();
  for (const branch of activeBranches()) for (const date of dates) {
    if (date > today) continue; // no history for days that have not happened yet
    const factor = mockFactor(`${branch}|${date}`) * WEEKDAY_WEIGHT[new Date(`${date}T00:00:00`).getDay()];
    for (const key in MOCK_DAY) totals[key] += Math.round(MOCK_DAY[key] * factor);
  }
  return totals;
}
const mockNet = m => m.gross - m.discount + m.service + m.tax + m.delivery;
function billsIn(dates, statuses = ['paid']) {
  const branches = activeBranches();
  const days = new Set(dates);
  return state.bills.filter(bill => branches.includes(bill.branch) && days.has(bill.date) && statuses.includes(bill.status || 'paid'));
}
const sumOf = (list, key) => list.reduce((total, item) => total + (Number(item[key]) || 0), 0);
// Every figure the dashboard shows for one set of days.
function summarize(dates) {
  const mock = mockTotals(dates);
  const bills = billsIn(dates);
  const gross = mock.gross + sumOf(bills, 'subtotal');
  const discount = mock.discount + sumOf(bills, 'discount');
  const service = mock.service + sumOf(bills, 'service');
  const tax = mock.tax + sumOf(bills, 'tax');
  const delivery = mock.delivery + sumOf(bills, 'delivery');
  const rounding = sumOf(bills, 'rounding');
  const net = gross - discount + service + tax + delivery + rounding;
  const mockCounts = { dineIn: mock.dineIn, takeaway: mock.takeaway, delivery: mock.deliveryBills };
  const mockCount = mockCounts.dineIn + mockCounts.takeaway + mockCounts.delivery;
  const byType = Object.fromEntries(TYPE_META.map(([type]) => {
    const real = bills.filter(bill => bill.type === type);
    return [type, { n: mockCounts[type] + real.length, amount: (mockCount ? mockNet(mock) * mockCounts[type] / mockCount : 0) + sumOf(real, 'total') }];
  }));
  const refunds = billsIn(dates, ['refund']);
  const voids = billsIn(dates, ['void']);
  return {
    mock, bills, gross, discount, service, tax, delivery, rounding, net, byType,
    count: mockCount + bills.length,
    cash: mock.cash + sumOf(bills.filter(bill => bill.payment === 'cash'), 'total'),
    refund: { amount: mock.refund + sumOf(refunds, 'total'), n: mock.refundBills + refunds.length },
    destroy: { amount: mock.destroy + sumOf(voids, 'total'), n: mock.destroyBills + voids.length }
  };
}
function shortDate(iso) { return new Date(`${iso}T00:00:00`).toLocaleDateString(state.lang === 'en' ? 'en-GB' : 'th-TH', { day: 'numeric', month: 'short' }); }
function weekdayName(day, style = 'short') { return new Date(2024, 0, 7 + day).toLocaleDateString(state.lang === 'en' ? 'en-GB' : 'th-TH', { weekday: style }); } // 7 Jan 2024 was a Sunday
function rangeLabel() {
  if (state.startDate === state.endDate) return state.startDate === isoDate() ? L('วันนี้', 'Today') : shortDate(state.startDate);
  return `${shortDate(state.startDate)} – ${shortDate(state.endDate)}`;
}
function compactMoney(value) {
  if (Math.abs(value) >= 1e6) return `฿${(value / 1e6).toFixed(1)}M`;
  if (Math.abs(value) >= 1e4) return `฿${(value / 1e3).toFixed(1)}K`;
  return money(Math.round(value));
}
function donut(segments, centerTop, centerBottom) {
  const total = segments.reduce((sum, seg) => sum + seg.value, 0);
  const radius = 52; const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const arcs = total ? segments.filter(seg => seg.value > 0).map(seg => {
    const length = seg.value / total * circumference;
    const arc = `<circle r="${radius}" cx="70" cy="70" fill="none" stroke="${seg.color}" stroke-width="18" stroke-dasharray="${length} ${circumference - length}" stroke-dashoffset="${-offset}"><title>${esc(seg.label)}: ${seg.value} บิล</title></circle>`;
    offset += length;
    return arc;
  }).join('') : '';
  return `<svg class="donut" viewBox="0 0 140 140" role="img" aria-label="${esc(segments.map(seg => `${seg.label} ${seg.value} บิล`).join(', '))}"><circle r="${radius}" cx="70" cy="70" fill="none" stroke="var(--card-raised)" stroke-width="18"></circle><g transform="rotate(-90 70 70)">${arcs}</g><text x="70" y="66" text-anchor="middle" class="donut-big">${esc(centerTop)}</text><text x="70" y="86" text-anchor="middle" class="donut-small">${esc(centerBottom)}</text></svg>`;
}
function barChart(bars, { color = 'var(--orange)', className = '' } = {}) {
  const max = Math.max(1, ...bars.map(bar => bar.value));
  return `<div class="bar-chart ${className}">${bars.map(bar => `<div class="bar-col" title="${esc(bar.title || bar.label)}: ${money(Math.round(bar.value))}"><b>${bar.value ? compactMoney(bar.value) : '–'}</b><i style="height:${bar.value / max * 100}%;background:${color}"></i><span>${esc(bar.label)}</span></div>`).join('')}</div>`;
}
function renderDashboard() {
  const dates = datesInRange(state.startDate, state.endDate);
  const now = summarize(dates);
  const previous = summarize(dates.map(date => shiftDays(date, -dates.length)));
  const change = previous.net ? (now.net - previous.net) / previous.net * 100 : null;
  const range = rangeLabel();
  const countSafe = Math.max(1, now.count);
  const cashShare = Math.min(100, now.cash / Math.max(now.net, 1) * 100);
  const recent = [...now.bills].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);

  // Daily chart: the selected days (last 31 at most), or the 7 days ending on the end date for short ranges.
  const dailyDates = dates.length >= 7 ? dates.slice(-31) : Array.from({ length: 7 }, (_, i) => shiftDays(state.endDate, i - 6));
  const daily = dailyDates.map(date => ({ label: dailyDates.length > 7 ? String(Number(date.slice(8))) : weekdayName(new Date(`${date}T00:00:00`).getDay()), title: shortDate(date), value: summarize([date]).net }));

  // Time-of-day chart: mock net spread over the day's profile + real bills by the hour they were opened/closed.
  const mode = state.chartMode === 'open' ? 'open' : 'close';
  const mockShare = mockNet(now.mock);
  const timeBars = TIME_SLOTS.map(slot => {
    const real = now.bills.filter(bill => { const hour = new Date(mode === 'open' ? bill.openedAt : bill.createdAt).getHours(); return hour >= slot.from && hour < slot.to; });
    return { key: slot.label, label: slot.en ? L(slot.label, slot.en) : slot.label, value: mockShare * slot[mode] + sumOf(real, 'total'), bills: real.length };
  }).filter(bar => bar.value > 0 || !['ก่อน 10', 'หลัง 22'].includes(bar.key));

  // Day-of-week chart over the selected range.
  const weekdayBars = WEEKDAYS.map(day => {
    const matching = dates.filter(date => new Date(`${date}T00:00:00`).getDay() === day);
    return { label: weekdayName(day), title: `${weekdayName(day, 'long')} (${matching.length} ${L('วัน', 'days')})`, value: matching.length ? summarize(matching).net : 0 };
  });

  const changeBadge = change === null ? '' : `<span class="net-change ${change < 0 ? 'down' : ''}" title="เทียบกับ ${dates.length} วันก่อนหน้า">${change < 0 ? '↓' : '↑'} ${Math.abs(change).toFixed(1)}%</span>`;
  return `<div class="page-heading"><div><h1>${L('ภาพรวมร้านค้า', 'Store overview')}</h1><p>${L('สรุปผลการดำเนินงานของร้าน', 'Store performance')} · ${esc(activeBranches().join(', '))} · ${esc(range)}</p></div><div class="heading-actions"><button class="btn" data-page="sales">${L('ดูบิลขาย', 'View bills')}</button><button class="btn btn-primary" data-action="open-pos">${L('＋ เปิดหน้าขาย', '＋ Open POS')}</button></div></div>
<div class="grid dashboard-grid">
<article class="panel"><div class="panel-title"><span>${L('ยอดขายสุทธิ', 'Net sales')}</span><span class="eyebrow">${esc(range)}</span></div><div class="eyebrow">${L('ยอดรวมหลังหักส่วนลดและภาษี', 'After discounts, incl. tax')}</div><div class="net-number">${money(now.net)} ${changeBadge}</div><div class="legend"><span><i class="dot" style="background:var(--orange)"></i>${L('เงินสด', 'Cash')} ${money(now.cash)}</span><span><i class="dot" style="background:var(--blue)"></i>${L('ช่องทางอื่น', 'Other')} ${money(Math.max(0, now.net - now.cash))}</span></div><div class="pay-bar"><i class="pay-bar-cash" style="width:${cashShare}%"></i><i class="pay-bar-other" style="width:${100 - cashShare}%"></i></div><table class="breakdown"><tbody><tr><td>${L('ยอดขายรวม', 'Gross sales')}</td><td>${money(now.gross)}</td></tr><tr><td>${L('ส่วนลดสินค้าและท้ายบิล', 'Item & bill discounts')}</td><td>− ${money(now.discount)}</td></tr><tr><td>${L('ค่าบริการ Service Charge', 'Service charge')}</td><td>${money(now.service)}</td></tr><tr><td>${L('ค่าจัดส่ง', 'Delivery fee')}</td><td>${money(now.delivery)}</td></tr><tr><td>${L('ภาษีมูลค่าเพิ่ม VAT 7%', 'VAT 7%')}</td><td>${money(now.tax)}</td></tr><tr><td>${L('ยอดปัดเศษ', 'Rounding')}</td><td>${money(now.rounding)}</td></tr><tr><td>${L('ยอดรวมสุทธิ', 'Net total')}</td><td>${money(now.net)}</td></tr></tbody></table></article>
<article class="panel"><div class="panel-title"><span>${L('บิลที่ปิดไปแล้ว', 'Closed bills')}</span><button class="btn btn-small btn-quiet" data-page="sales">${L('ดูเพิ่มเติม →', 'More →')}</button></div><div class="closed-wrap">${donut(TYPE_META.map(([type, , color]) => ({ label: typeName(type), color, value: now.byType[type].n })), `${now.count} ${L('บิล', 'bills')}`, compactMoney(now.net))}<div class="closed-types">${TYPE_META.map(([type, , color]) => { const { n, amount } = now.byType[type]; return `<div class="type-row"><span class="type-label"><i class="dot" style="background:${color}"></i>${typeName(type)}</span><strong class="type-value">${money(amount)}</strong><span class="type-count"><span>${n} ${L('บิล', 'bills')}</span><span>${Math.round(n / countSafe * 100)}%</span></span></div>`; }).join('')}</div></div>
<div class="panel-title" style="margin-top:22px"><span>${L('บิลที่ยกเลิก', 'Cancelled bills')}</span><span class="badge">${esc(range)}</span></div><div class="void-grid"><button class="void-item" data-sales-status="refund"><small>${L('คืนเงิน', 'Refund')}</small><strong>${money(now.refund.amount)}</strong><small>${now.refund.n} ${L('บิล', 'bills')}</small></button><button class="void-item" data-sales-status="void"><small>${L('ทำลาย', 'Void')}</small><strong>${money(now.destroy.amount)}</strong><small>${now.destroy.n} ${L('บิล', 'bills')}</small></button></div></article>
<article class="panel chart-panel"><div class="chart-head"><div><div class="panel-title" style="margin:0 0 4px">${L('ยอดขายรายวัน', 'Daily sales')}</div><span class="eyebrow">${dailyDates.length > 7 ? `${shortDate(dailyDates[0])} – ${shortDate(dailyDates.at(-1))}` : L(`7 วันถึง ${shortDate(state.endDate)}`, `7 days to ${shortDate(state.endDate)}`)}</span></div><button class="btn btn-small" data-page="sales">${L('ดูรายงาน', 'View report')}</button></div>${barChart(daily, { className: dailyDates.length > 14 ? 'dense' : '' })}</article>
<article class="panel"><div class="chart-head"><div><div class="panel-title" style="margin:0 0 4px">${L('ยอดขายแยกตามช่วงเวลา', 'Sales by time of day')}</div><span class="eyebrow">${mode === 'open' ? L('ตามเวลาเปิดบิล', 'By opening time') : L('ตามเวลาปิดบิล', 'By closing time')} · ${esc(range)}</span></div><div class="segmented" role="group" aria-label="${L('ดูตามเวลา', 'View by time')}"><button class="${mode === 'open' ? 'selected' : ''}" data-chart="open" aria-pressed="${mode === 'open'}">${L('เปิดบิล', 'Opened')}</button><button class="${mode === 'close' ? 'selected' : ''}" data-chart="close" aria-pressed="${mode === 'close'}">${L('ปิดบิล', 'Closed')}</button></div></div>${barChart(timeBars, { color: 'var(--blue)' })}</article>
<article class="panel"><div class="chart-head"><div><div class="panel-title" style="margin:0 0 4px">${L('ยอดขายแยกตามช่วงวัน', 'Sales by day of week')}</div><span class="eyebrow">${dates.length < 7 ? L(`ช่วงที่เลือกมี ${dates.length} วัน · เลือก 7 วันขึ้นไปเพื่อดูครบทุกวัน`, `${dates.length} day(s) selected · pick 7+ days to see every weekday`) : L(`รวม ${dates.length} วัน`, `${dates.length} days`)}</span></div></div>${barChart(weekdayBars, { color: 'var(--green)' })}</article>
<article class="panel void-panel"><div class="panel-title"><span>${L('บิลล่าสุดที่ปิดแล้ว', 'Latest closed bills')}</span><button class="btn btn-small btn-quiet" data-page="sales">${L('ดูเพิ่มเติม →', 'More →')}</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>${L('เวลา', 'Time')}</th><th>${L('สาขา', 'Branch')}</th><th>${L('ประเภท', 'Type')}</th><th>${L('ช่องทางชำระ', 'Payment')}</th><th>${L('ยอดสุทธิ', 'Net')}</th></tr></thead><tbody>${recent.length ? recent.map(bill => `<tr><td>${esc(bill.time)}</td><td>${esc(bill.branch)}</td><td>${typeName(bill.type)}</td><td>${paymentName(bill.payment)}</td><td>${money(bill.total)}</td></tr>`).join('') : `<tr><td colspan="5" class="empty">${L('รายการบิลที่ปิดจากหน้าขายจะแสดงที่นี่', 'Bills closed at the POS appear here')}</td></tr>`}</tbody></table></div></article>
</div>`;
}
// ---- Sales page: real POS bills with refund / void ----
const BILL_STATUS = { paid: ['ชำระแล้ว', 'green'], refund: ['คืนเงิน', 'blue'], void: ['ทำลาย', 'orange'] };
function renderSales() {
  const dates = datesInRange(state.startDate, state.endDate);
  const filter = state.salesStatus || 'all';
  const query = (state.salesSearch || '').toLowerCase();
  const all = billsIn(dates, ['paid', 'refund', 'void']).sort((a, b) => b.createdAt - a.createdAt);
  const rows = all.filter(bill => (filter === 'all' || bill.status === filter)
    && `${bill.id} ${bill.name} ${bill.phone || ''} ${typeName(bill.type)} ${paymentName(bill.payment)}`.toLowerCase().includes(query));
  const paid = all.filter(bill => bill.status === 'paid');
  return `<div class="page-heading"><div><h1>${esc(pageLabel('sales'))}</h1><p>บิลที่ปิดจากหน้าขาย · ${esc(activeBranches().join(', '))} · ${esc(rangeLabel())}</p></div></div>
<div class="sales-stats"><div class="panel"><small>${L('บิลที่ชำระแล้ว', 'Paid bills')}</small><strong>${paid.length}</strong></div><div class="panel"><small>${L('ยอดสุทธิ', 'Net')}</small><strong>${money(sumOf(paid, 'total'))}</strong></div><div class="panel"><small>${L('คืนเงิน / ทำลาย', 'Refunded / voided')}</small><strong>${all.length - paid.length}</strong></div></div>
<div class="panel"><div class="toolbar"><input class="search-input" id="sales-search" type="search" placeholder="${L('ค้นหาเลขบิล ชื่อโต๊ะ หรือเบอร์สมาชิก...', 'Search bill no., table or member phone...')}" value="${esc(state.salesSearch || '')}"><select id="sales-status" aria-label="${L('กรองตามสถานะบิล', 'Filter by bill status')}">${[['all', 'ทุกสถานะ'], ...Object.entries(BILL_STATUS).map(([key, [label]]) => [key, label])].map(([value, label]) => `<option value="${value}" ${filter === value ? 'selected' : ''}>${label}</option>`).join('')}</select><span class="badge">${rows.length} บิล</span></div>
<div class="table-wrap"><table class="data-table"><thead><tr><th>${L('เลขบิล', 'Bill no.')}</th><th>${L('เวลาปิดบิล', 'Closed at')}</th><th>${L('สาขา', 'Branch')}</th><th>${L('โต๊ะ / ออร์เดอร์', 'Table / order')}</th><th>${L('ประเภท', 'Type')}</th><th>${L('ชำระด้วย', 'Paid by')}</th><th>${L('ยอดสุทธิ', 'Net')}</th><th>${L('สถานะ', 'Status')}</th><th>${L('จัดการ', 'Actions')}</th></tr></thead><tbody>${rows.map(bill => { const [label, tone] = BILL_STATUS[bill.status] || BILL_STATUS.paid; return `<tr><td><strong>${esc(bill.id)}</strong></td><td>${esc(bill.time)}</td><td>${esc(bill.branch)}</td><td>${esc(bill.name)}</td><td>${typeName(bill.type)}</td><td>${paymentName(bill.payment)}</td><td>${money(bill.total)}</td><td><span class="badge ${tone}" ${bill.voidReason ? `title="${esc(bill.voidReason)}"` : ''}>${label}</span></td><td><div class="table-actions"><button class="btn btn-small" data-bill-receipt="${esc(bill.id)}">${L('ใบเสร็จ', 'Receipt')}</button>${bill.status === 'paid' ? `<button class="btn btn-small" data-bill-cancel="${esc(bill.id)}" data-kind="refund">${L('คืนเงิน', 'Refund')}</button><button class="btn btn-small btn-danger" data-bill-cancel="${esc(bill.id)}" data-kind="void">${L('ทำลาย', 'Void')}</button>` : ''}</div></td></tr>`; }).join('') || `<tr><td colspan="9" class="empty">${all.length ? 'ไม่พบบิลที่ตรงกับการค้นหา' : 'ยังไม่มีบิลจากหน้าขายในช่วงวันที่และสาขาที่เลือก'}</td></tr>`}</tbody></table></div>
<p class="eyebrow" style="margin:12px 0 0">${L('ยอดย้อนหลังจำลองแสดงเฉพาะในภาพรวมร้านค้า หน้านี้แสดงบิลที่ปิดจากหน้าขายจริง', 'Simulated history shows only on the overview; this page lists real POS bills.')}</p></div>`;
}
function cancelBill(id, kind) {
  const bill = state.bills.find(entry => entry.id === id);
  if (!bill || bill.status !== 'paid') return;
  const title = kind === 'refund' ? 'คืนเงินบิล' : 'ทำลายบิล';
  dialogContent.innerHTML = `<h2>${title} ${esc(bill.id)}</h2><p class="eyebrow">${esc(bill.name)} · ${money(bill.total)} · ${paymentName(bill.payment)}</p><p>${kind === 'refund' ? 'คืนเงินให้ลูกค้าเต็มจำนวน และนำยอดออกจากยอดขายสุทธิ' : 'ยกเลิกบิลที่ออกผิด และนำยอดออกจากยอดขายสุทธิ'} ทำย้อนกลับไม่ได้</p><form id="cancel-form"><div class="form-row"><label for="cancel-reason">${L('เหตุผล', 'Reason')}</label><input id="cancel-reason" required placeholder="${kind === 'refund' ? 'เช่น ลูกค้าไม่ได้รับอาหาร' : 'เช่น คีย์รายการผิด'}"></div><div class="dialog-actions"><button type="button" class="btn" data-action="close-dialog">${L('ยกเลิก', 'Cancel')}</button><button class="btn btn-danger" type="submit">ยืนยัน${title}</button></div></form>`;
  dialog.showModal();
  document.querySelector('#cancel-form').addEventListener('submit', event => {
    event.preventDefault();
    Object.assign(bill, { status: kind, voidReason: document.querySelector('#cancel-reason').value.trim(), voidedAt: Date.now() });
    const member = bill.memberId && state.members.find(entry => entry.id === bill.memberId);
    if (member) { member.points = Math.max(0, member.points - (bill.pointsEarned || 0)) + (bill.pointsRedeemed || 0); member.visits = Math.max(0, member.visits - 1); member.spent = Math.max(0, member.spent - bill.total); }
    save(); dialog.close(); render(); showToast(`${title} ${bill.id} แล้ว`);
  });
}
const ZONE_EN = { 'ทั้งหมด': 'All', 'โซนในร้าน': 'Indoor', 'โซนด้านนอก': 'Outdoor' };
function zoneName(zone) { return state.lang === 'en' ? ZONE_EN[zone] || zone : zone; }
function displayName(name) { return state.lang === 'en' ? String(name).replace(/^โต๊ะ /, 'Table ').replace(/^ซื้อกลับบ้าน /, 'Takeaway ').replace(/^เดลิเวอรี่ /, 'Delivery ').replace(' · บิลแยก ', ' · Split ') : name; }
function typeName(type) { return ({ dineIn: L('ทานที่ร้าน', 'Dine-in'), takeaway: L('ซื้อกลับบ้าน', 'Takeaway'), delivery: L('การจัดส่ง', 'Delivery') })[type] || type; }
function paymentName(payment) { return ({ cash: L('เงินสด', 'Cash'), qr: L('พร้อมเพย์ QR', 'PromptPay QR'), card: L('บัตรเครดิต', 'Credit card') })[payment] || payment; }
function tableStatus(status) { return ({ available: L('โต๊ะว่าง', 'Free'), occupied: L('มีลูกค้า', 'Occupied'), bill: L('รอเช็กบิล', 'Awaiting bill'), reserved: L('จองแล้ว', 'Reserved') })[status] || status; }
function renderPos() {
  if (state.posScreen === 'order') return renderOrder();
  if (state.posScreen === 'checkout') return renderCheckout();
  const zones = ['ทั้งหมด', ...new Set(state.tables.map(table => table.zone))];
  const visible = state.tables.filter(table => state.selectedZone === 'ทั้งหมด' || table.zone === state.selectedZone);
  const openSpecial = Object.values(state.orders).filter(order => !order.tableId);
  const specialSection = openSpecial.length ? `<section class="open-orders"><div class="panel-title"><span>${L('ออร์เดอร์ซื้อกลับบ้าน / เดลิเวอรี่ที่ยังไม่ชำระ', 'Unpaid takeaway / delivery / split bills')}</span><span class="badge orange">${openSpecial.length} ${L('รายการ', 'open')}</span></div><div class="table-layout">${openSpecial.map(order => { const total = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0); return `<button class="table-card ${order.type === 'delivery' ? 'reserved' : 'occupied'}" data-open-order="${esc(order.id)}"><span class="table-dot"></span><span class="table-no">${esc(order.id)}</span><span class="table-state">${typeName(order.type)} · เปิด ${esc(order.opened)}<br>${order.items.reduce((n, item) => n + item.quantity, 0)} รายการ · ${money(total)}</span></button>`; }).join('')}</div></section>` : '';
  return `<div class="pos-header"><button class="btn btn-quiet" data-action="back-dashboard">${L('← กลับหน้าจัดการ', '← Back office')}</button><h1>${L('ผังโต๊ะ', 'Floor plan')}</h1><span class="badge">${state.tables.filter(t => t.status === 'available').length} ${L('โต๊ะว่าง', 'free')}</span><label class="pos-branch"><span class="sr-only">${L('สาขาที่ขาย', 'Selling branch')}</span><select id="pos-branch">${state.branches.map(branch => `<option ${state.posBranch === branch ? 'selected' : ''}>${esc(branch)}</option>`).join('')}</select></label><div class="heading-actions" style="margin-left:auto"><button class="btn" data-action="new-special" data-type="takeaway">${L('＋ ซื้อกลับบ้าน', '＋ Takeaway')}</button><button class="btn btn-primary" data-action="new-special" data-type="delivery">${L('＋ เดลิเวอรี่', '＋ Delivery')}</button></div></div><div class="pos-zones">${zones.map(zone => `<button class="btn zone-chip ${state.selectedZone === zone ? 'selected' : ''}" data-zone="${esc(zone)}">${esc(zoneName(zone))}</button>`).join('')}</div><div class="table-legend">${[['available'],['occupied'],['bill'],['reserved']].map(([key]) => { const label = tableStatus(key); return  `<span><i class="dot" style="background:${key === 'available' ? 'var(--green)' : key === 'occupied' ? 'var(--orange)' : key === 'bill' ? 'var(--yellow)' : 'var(--blue)'}"></i>${label}</span>`; }).join('')}</div><div class="table-layout">${visible.map(table => `<button class="table-card ${table.status}" data-table="${table.id}"><span class="table-dot"></span><span class="table-no">${esc(displayName(table.name))}</span><span class="table-state">${esc(zoneName(table.zone))} · ${table.seats} ${L('ที่นั่ง', 'seats')}<br>${tableStatus(table.status)}</span></button>`).join('')}</div>${specialSection}`;
}
function getActiveOrder() { return state.orders[state.activeOrderId] || null; }
function renderOrder() {
  const order = getActiveOrder();
  if (!order) { state.posScreen = 'tables'; return renderPos(); }
  const categories = ['ทั้งหมด', ...new Set(state.menu.map(item => item.category))];
  const items = state.menu.filter(item => item.active !== false && (state.category === 'ทั้งหมด' || item.category === state.category) && item.name.toLowerCase().includes(state.menuSearch.toLowerCase()));
  const subtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return `<div class="pos-header"><button class="btn btn-quiet" data-action="back-tables">${L('← ผังโต๊ะ', '← Floor plan')}</button><div><h1>${esc(displayName(order.name))}</h1><span class="eyebrow">${typeName(order.type)} · ${esc(order.opened)}</span></div><button class="btn btn-small" data-action="move-table">${L('ย้าย / รวมโต๊ะ', 'Move / merge')}</button></div><div class="pos-order-layout"><article class="panel order-menu-panel"><div class="toolbar"><input class="search-input" id="menu-search" type="search" placeholder="${L('ค้นหาเมนูอาหาร', 'Search dishes')}" value="${esc(state.menuSearch)}"></div><div class="menu-categories">${categories.map(category => `<button class="category-chip ${state.category === category ? 'selected' : ''}" data-category="${esc(category)}">${esc(category === 'ทั้งหมด' ? L('ทั้งหมด', 'All') : category)}</button>`).join('')}</div><div class="menu-grid">${items.map(item => `<button class="menu-tile" data-add-menu="${item.id}"><strong>${esc(item.name)}</strong><span>${esc(item.category)} · ${money(item.price)}</span></button>`).join('') || `<div class="empty">${L('ไม่พบเมนูอาหาร', 'No dishes found')}</div>`}</div></article><article class="panel current-order"><div class="panel-title"><span>${L('รายการที่สั่ง', 'Order')}</span><span class="badge">${order.items.reduce((n, item) => n + item.quantity, 0)} ${L('รายการ', 'items')}</span></div><div class="eyebrow">${esc(displayName(order.name))}</div><div class="order-lines">${order.items.length ? order.items.map((item, index) => `<div class="order-line"><div class="order-line-head"><strong>${esc(item.name)}</strong><span>${money(item.price * item.quantity)}</span></div>${item.modifier ? `<div class="order-line-sub">${esc(item.modifier)}</div>` : ''}${item.note ? `<div class="order-line-sub">หมายเหตุ: ${esc(item.note)}</div>` : ''}<div class="qty-controls"><button data-qty="${index}" data-delta="-1" aria-label="${L('ลดจำนวน', 'Decrease')}">−</button><span>${item.quantity}</span><button data-qty="${index}" data-delta="1" aria-label="${L('เพิ่มจำนวน', 'Increase')}">＋</button><button class="btn-quiet" data-remove-line="${index}" style="margin-left:auto">${L('ลบ', 'Delete')}</button>${item.sent ? `<span class="badge green">${L('ส่งครัวแล้ว', 'Sent')}</span>` : ''}</div></div>`).join('') : `<div class="empty">${L('เลือกเมนูเพื่อเริ่มรายการ', 'Pick a dish to start')}</div>`}</div><div class="order-total"><div class="total-row"><span>${L('รวมค่าอาหาร', 'Food total')}</span><strong>${money(subtotal)}</strong></div><button class="btn btn-small" data-action="send-kitchen" ${order.items.length ? '' : 'disabled'}>${L('ส่งรายการเข้าครัว', 'Send to kitchen')}</button><button class="btn btn-primary" data-action="go-checkout" ${order.items.length ? '' : 'disabled'} style="width:100%;margin-top:10px">${L('คิดเงิน', 'Check out')} · ${money(subtotal)}</button></div></article></div>`;
}
// ---- Members & points: earn 1 point per ฿25 paid, redeem 100 points for ฿10 ----
const POINT_EARN_BAHT = 25;
const POINT_REDEEM_BLOCK = 100;
const POINT_REDEEM_VALUE = 10;
const phoneDigits = value => String(value || '').replace(/\D/g, '');
function findMember(phone) { const digits = phoneDigits(phone); return digits.length >= 9 ? state.members.find(member => phoneDigits(member.phone) === digits) || null : null; }
function formatPhone(phone) { const d = phoneDigits(phone); return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : phone; }
function checkoutTotals(order) {
  const subtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  let voucherDiscount = 0;
  const voucher = state.voucher.trim().toUpperCase();
  if (voucher === 'SAVE10') voucherDiscount = subtotal * .1;
  if (voucher === 'WELCOME') voucherDiscount = Math.min(100, subtotal);
  const member = findMember(state.memberPhone);
  const blocks = member && state.redeemPoints ? Math.min(Math.floor(member.points / POINT_REDEEM_BLOCK), Math.floor((subtotal - voucherDiscount) / POINT_REDEEM_VALUE)) : 0;
  const pointsDiscount = Math.max(0, blocks) * POINT_REDEEM_VALUE;
  const discount = voucherDiscount + pointsDiscount;
  const base = Math.max(0, subtotal - discount);
  const service = base * .1;
  const tax = (base + service) * .07;
  const delivery = order.type === 'delivery' ? 40 : 0;
  const exact = base + service + tax + delivery;
  const total = Math.round(exact);
  return { subtotal, voucherDiscount, pointsDiscount, pointsRedeemed: Math.max(0, blocks) * POINT_REDEEM_BLOCK, discount, service, tax, delivery, rounding: total - exact, total,
    member, pointsEarned: member ? Math.floor(total / POINT_EARN_BAHT) : 0 };
}
function memberBox(totals) {
  const digits = phoneDigits(state.memberPhone);
  if (totals.member) {
    const m = totals.member;
    const maxBlocks = Math.floor(m.points / POINT_REDEEM_BLOCK);
    return `<div class="member-box found"><div><strong>${esc(m.name)}</strong><span>${esc(formatPhone(m.phone))} · ${m.points.toLocaleString('th-TH')} ${L('แต้ม', 'pts')}</span></div>${maxBlocks ? `<label class="check-row"><input type="checkbox" id="redeem-points" ${state.redeemPoints ? 'checked' : ''}> ${L(`ใช้แต้มแลกส่วนลด (${POINT_REDEEM_BLOCK} แต้ม = ฿${POINT_REDEEM_VALUE})`, `Redeem points (${POINT_REDEEM_BLOCK} pts = ฿${POINT_REDEEM_VALUE})`)}</label>` : `<span class="eyebrow">${L(`สะสมครบ ${POINT_REDEEM_BLOCK} แต้มเพื่อแลกส่วนลด`, `Collect ${POINT_REDEEM_BLOCK} pts to redeem`)}</span>`}<span class="eyebrow">${L('บิลนี้ได้รับ', 'This bill earns')} +${totals.pointsEarned} ${L('แต้ม', 'pts')}${totals.pointsRedeemed ? ` · ${L('ใช้', 'uses')} ${totals.pointsRedeemed} ${L('แต้ม', 'pts')}` : ''}</span></div>`;
  }
  if (digits.length >= 9) return `<div class="member-box"><span class="eyebrow">${L('ไม่พบสมาชิกเบอร์นี้', 'No member with this number')}</span><button class="btn btn-small" data-action="quick-member">＋ ${L('สมัครสมาชิกด้วยเบอร์นี้', 'Sign up with this number')}</button></div>`;
  return '';
}
function renderCheckout() {
  const order = getActiveOrder();
  if (!order) { state.posScreen = 'tables'; return renderPos(); }
  const totals = checkoutTotals(order);
  const perPerson = Math.ceil(totals.total / Math.max(1, state.splitCount));
  const lineCount = order.items.reduce((n, item) => n + item.quantity, 0);
  const row = (label, value) => `<div class="total-row"><span>${label}</span><span>${value}</span></div>`;
  return `<div class="pos-header"><button class="btn btn-quiet" data-action="back-order">← ${L('กลับรายการ', 'Back to order')}</button><h1>${L('คิดเงิน', 'Checkout')} · ${esc(displayName(order.name))}</h1></div><div class="checkout-layout"><article class="panel"><div class="panel-title">${L('สรุปยอดชำระ', 'Summary')} <span class="badge">VAT 7%</span></div>${row(L('ค่าอาหาร', 'Food'), money(totals.subtotal))}${totals.voucherDiscount ? row(L('ส่วนลด Voucher', 'Voucher discount'), `− ${money(totals.voucherDiscount)}`) : ''}${totals.pointsDiscount ? row(L('ส่วนลดจากแต้ม', 'Points discount'), `− ${money(totals.pointsDiscount)}`) : ''}${row('Service Charge 10%', money(totals.service))}${totals.delivery ? row(L('ค่าจัดส่ง', 'Delivery fee'), money(totals.delivery)) : ''}${row('VAT 7%', money(totals.tax))}<div class="total-row grand"><span>${L('ยอดสุทธิ', 'Total')}</span><span>${money(totals.total)}</span></div>
<div class="form-row"><label for="voucher">${L('โค้ดส่วนลด (SAVE10 หรือ WELCOME)', 'Discount code (SAVE10 or WELCOME)')}</label><div style="display:flex;gap:7px"><input id="voucher" style="flex:1" placeholder="${L('กรอกโค้ดส่วนลด', 'Enter code')}" value="${esc(state.voucher)}"><button class="btn" data-action="apply-voucher">${L('ใช้โค้ด', 'Apply')}</button></div></div>
<div class="form-row"><label for="member-phone">${L('สมาชิกสะสมแต้ม · เบอร์โทรศัพท์', 'Loyalty member · phone')}</label><input id="member-phone" type="tel" inputmode="tel" placeholder="08X XXX XXXX" value="${esc(state.memberPhone)}">${memberBox(totals)}</div>
<div class="form-row"><label for="split-count">${L('หารเท่ากัน', 'Split evenly')}</label><select id="split-count">${[1,2,3,4,5,6].map(n => `<option value="${n}" ${state.splitCount === n ? 'selected' : ''}>${n === 1 ? L('ไม่หาร', 'No split') : L(`หาร ${n} คน · ${money(perPerson)} / คน`, `${n} people · ${money(perPerson)} each`)}</option>`).join('')}</select></div>
${lineCount > 1 ? `<button class="btn" data-action="split-items" style="width:100%">✂ ${L('แยกบิลตามรายการอาหาร', 'Split bill by item')}</button>` : ''}</article>
<article class="panel"><div class="panel-title">${L('ช่องทางชำระเงิน', 'Payment method')}</div><div class="payment-options">${[['cash', L('เงินสด', 'Cash')], ['qr', L('พร้อมเพย์ QR', 'PromptPay QR')], ['card', L('บัตรเครดิต', 'Credit card')]].map(([value, label]) => `<label class="payment-choice ${state.payment === value ? 'selected' : ''}"><input type="radio" name="payment" value="${value}" ${state.payment === value ? 'checked' : ''}>${label}</label>`).join('')}</div>${state.payment === 'cash' ? `<div class="form-row"><label for="cash">${L('รับเงินสด', 'Cash received')}</label><input type="number" id="cash" min="0" value="${esc(state.cashReceived || totals.total)}"></div><div class="total-row"><span>${L('เงินทอน', 'Change')}</span><strong>${money(Math.max(0, Number(state.cashReceived || totals.total) - totals.total))}</strong></div>` : state.payment === 'qr' ? `<div class="qr-preview"><div class="qr-grid"></div><strong>${L('พร้อมเพย์', 'PromptPay')}</strong><span>${L('สแกนเพื่อชำระเงิน', 'Scan to pay')}</span></div>` : `<div class="empty">${L('แตะหรือเสียบบัตรที่เครื่องรับชำระ', 'Tap or insert card on the terminal')}</div>`}<button class="btn btn-primary" data-action="complete-payment" style="width:100%;margin-top:18px">${L('ยืนยันชำระเงิน', 'Confirm payment')} · ${money(totals.total)}</button></article></div>`;
}
// Move chosen quantities of each line into a new bill for the same table, then check that one out first.
function splitByItems() {
  const order = getActiveOrder();
  if (!order) return;
  dialogContent.innerHTML = `<h2>${L('แยกบิลตามรายการ', 'Split bill by item')}</h2><p class="eyebrow">${L('เลือกจำนวนของแต่ละรายการที่จะย้ายไปบิลใหม่ บิลใหม่จะคิดเงินก่อน ส่วนที่เหลืออยู่ในบิลเดิม', 'Choose how many of each item go to the new bill. The new bill is paid first; the rest stays on this one.')}</p><form id="split-form"><div class="split-lines">${order.items.map((item, index) => `<label class="split-line"><span><strong>${esc(item.name)}</strong><small>${esc(item.modifier || '')} · ${money(item.price)} × ${item.quantity}</small></span><input type="number" min="0" max="${item.quantity}" value="0" data-split-line="${index}" aria-label="${esc(item.name)}"></label>`).join('')}</div><div class="total-row grand"><span>${L('ค่าอาหารบิลใหม่', 'New bill food total')}</span><span id="split-preview">${money(0)}</span></div><div class="dialog-actions"><button type="button" class="btn" data-action="close-dialog">${L('ยกเลิก', 'Cancel')}</button><button class="btn btn-primary" type="submit">${L('แยกบิลและคิดเงิน', 'Split and check out')}</button></div></form>`;
  dialog.showModal();
  const form = document.querySelector('#split-form');
  const picks = () => [...form.querySelectorAll('[data-split-line]')].map(input => ({ index: Number(input.dataset.splitLine), qty: Math.max(0, Math.min(order.items[Number(input.dataset.splitLine)].quantity, Math.floor(Number(input.value) || 0))) }));
  form.addEventListener('input', () => { document.querySelector('#split-preview').textContent = money(picks().reduce((sum, pick) => sum + order.items[pick.index].price * pick.qty, 0)); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const chosen = picks().filter(pick => pick.qty > 0);
    const moving = chosen.reduce((n, pick) => n + pick.qty, 0);
    const total = order.items.reduce((n, item) => n + item.quantity, 0);
    if (!moving) return showToast(L('เลือกอย่างน้อย 1 รายการ', 'Pick at least one item'));
    if (moving >= total) return showToast(L('ย้ายทุกรายการไม่ได้ ใช้คิดเงินทั้งบิลแทน', 'That is every item — just check out the whole bill'));
    const parentKey = order.parentTableId || order.tableId || order.id;
    const siblings = Object.values(state.orders).filter(entry => entry.splitOf === parentKey).length;
    const id = `${parentKey}-S${siblings + 2}`;
    const items = chosen.map(pick => ({ ...order.items[pick.index], id: crypto.randomUUID(), quantity: pick.qty }));
    chosen.forEach(pick => { order.items[pick.index].quantity -= pick.qty; });
    order.items = order.items.filter(item => item.quantity > 0);
    state.orders[id] = { id, tableId: null, splitOf: parentKey, parentTableId: order.tableId || order.parentTableId || null, parentOrderId: order.id, name: `${order.name.split(' · ')[0]} · ${L('บิลแยก', 'Split')} ${siblings + 2}`, type: order.type, opened: order.opened, openedAt: order.openedAt, items };
    state.activeOrderId = id; state.posScreen = 'checkout'; state.splitCount = 1; state.cashReceived = checkoutTotals(state.orders[id]).total;
    save(); dialog.close(); render(); showToast(L(`แยก ${moving} รายการไปบิลใหม่แล้ว`, `Moved ${moving} items to a new bill`));
  });
}
function newBillId() {
  let id;
  do { id = `B-${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 10)}`; } while (state.bills.some(bill => bill.id === id));
  return id;
}
function closeOrder() {
  const order = getActiveOrder();
  if (!order || !order.items.length) return showToast(L('เพิ่มรายการอาหารก่อนชำระเงิน', 'Add items before payment'));
  const totals = checkoutTotals(order);
  const member = totals.member;
  const bill = { id: newBillId(), name: order.name, type: order.type, time: new Date().toLocaleString('th-TH'), payment: state.payment, total: totals.total, subtotal: totals.subtotal, discount: totals.discount, service: totals.service, tax: totals.tax, delivery: totals.delivery, rounding: totals.rounding,
    phone: state.memberPhone, memberId: member?.id || null, memberName: member?.name || '', pointsEarned: totals.pointsEarned, pointsRedeemed: totals.pointsRedeemed,
    branch: state.posBranch, date: isoDate(), openedAt: order.openedAt || Date.now(), createdAt: Date.now(), status: 'paid', items: order.items.map(item => ({ name: item.name, quantity: item.quantity, price: item.price, modifier: item.modifier })) };
  state.bills.push(bill);
  if (member) {
    member.points = Math.max(0, member.points - totals.pointsRedeemed) + totals.pointsEarned;
    member.visits += 1; member.spent += totals.total; member.lastVisit = bill.date;
  }
  if (order.tableId) {
    const table = state.tables.find(entry => entry.id === order.tableId);
    if (table) table.status = 'available';
  }
  delete state.orders[order.id];
  // After paying a split bill, carry on with what is left of the original bill.
  const rest = order.parentOrderId && state.orders[order.parentOrderId];
  state.lastReceipt = bill;
  state.activeOrderId = rest ? rest.id : ''; state.posScreen = rest ? 'checkout' : 'tables';
  state.voucher = ''; state.memberPhone = ''; state.redeemPoints = false; state.splitCount = 1; state.payment = 'cash'; state.cashReceived = rest ? checkoutTotals(rest).total : 0;
  save(); showReceipt(state.lastReceipt);
}
// ---- CRM: members and loyalty points ----
function renderCRM() {
  const query = (state.crmSearch || '').toLowerCase();
  const digits = phoneDigits(query);
  const rows = state.members.filter(member => member.name.toLowerCase().includes(query) || (digits && phoneDigits(member.phone).includes(digits)))
    .sort((a, b) => b.points - a.points);
  const month = isoDate().slice(0, 7);
  const outstanding = state.members.reduce((sum, member) => sum + member.points, 0);
  const memberBills = state.bills.filter(bill => bill.memberId && bill.status === 'paid');
  return `<div class="page-heading"><div><h1>${esc(pageLabel('crm'))}</h1><p>${L(`สะสม 1 แต้มทุก ฿${POINT_EARN_BAHT} · แลก ${POINT_REDEEM_BLOCK} แต้ม = ส่วนลด ฿${POINT_REDEEM_VALUE} ที่หน้าคิดเงิน`, `Earn 1 pt per ฿${POINT_EARN_BAHT} · ${POINT_REDEEM_BLOCK} pts = ฿${POINT_REDEEM_VALUE} off at checkout`)}</p></div><div class="heading-actions"><button class="btn btn-primary" data-action="add-member">＋ ${L('เพิ่มสมาชิก', 'Add member')}</button></div></div>
<div class="sales-stats"><div class="panel"><small>${L('สมาชิกทั้งหมด', 'Members')}</small><strong>${state.members.length}</strong></div><div class="panel"><small>${L('สมัครเดือนนี้', 'Joined this month')}</small><strong>${state.members.filter(member => (member.joined || '').startsWith(month)).length}</strong></div><div class="panel"><small>${L('แต้มคงเหลือรวม', 'Points outstanding')}</small><strong>${outstanding.toLocaleString('th-TH')}</strong></div></div>
<div class="panel"><div class="toolbar"><input class="search-input" id="crm-search" type="search" placeholder="${L('ค้นหาชื่อหรือเบอร์โทร...', 'Search name or phone...')}" value="${esc(state.crmSearch || '')}"><span class="badge">${rows.length} ${L('คน', 'members')}</span><span class="badge green">${memberBills.length} ${L('บิลจากสมาชิก', 'member bills')}</span></div>
<div class="table-wrap"><table class="data-table"><thead><tr><th>${L('ชื่อ', 'Name')}</th><th>${L('เบอร์โทร', 'Phone')}</th><th>${L('แต้ม', 'Points')}</th><th>${L('มาใช้บริการ', 'Visits')}</th><th>${L('ยอดใช้จ่ายสะสม', 'Total spent')}</th><th>${L('มาล่าสุด', 'Last visit')}</th><th>${L('จัดการ', 'Actions')}</th></tr></thead><tbody>${rows.map(member => `<tr><td><strong>${esc(member.name)}</strong></td><td>${esc(formatPhone(member.phone))}</td><td><span class="badge orange">${member.points.toLocaleString('th-TH')}</span></td><td>${member.visits}</td><td>${money(member.spent)}</td><td>${member.lastVisit ? esc(shortDate(member.lastVisit)) : '—'}</td><td><div class="table-actions"><button class="btn btn-small" data-edit-member="${esc(member.id)}">${L('แก้ไข', 'Edit')}</button><button class="btn btn-small btn-danger" data-delete-member="${esc(member.id)}">${L('ลบ', 'Delete')}</button></div></td></tr>`).join('') || `<tr><td colspan="7" class="empty">${L('ไม่พบสมาชิก', 'No members found')}</td></tr>`}</tbody></table></div></div>`;
}
function memberForm(member = {}, { phone = '', onSaved } = {}) {
  dialogContent.innerHTML = `<h2>${member.id ? L('แก้ไขสมาชิก', 'Edit member') : L('เพิ่มสมาชิกใหม่', 'New member')}</h2><form id="member-form"><div class="form-row"><label for="member-name">${L('ชื่อ', 'Name')}</label><input id="member-name" required value="${esc(member.name || '')}" placeholder="${L('เช่น คุณสมใจ', 'e.g. Khun Somjai')}"></div><div class="form-row"><label for="member-tel">${L('เบอร์โทรศัพท์', 'Phone')}</label><input id="member-tel" type="tel" inputmode="tel" required value="${esc(member.phone || phone)}" placeholder="08X XXX XXXX"></div><div class="form-row"><label for="member-points">${L('แต้มคงเหลือ', 'Points')}</label><input id="member-points" type="number" min="0" step="1" value="${esc(member.points ?? 0)}"></div><div class="dialog-actions"><button type="button" class="btn" data-action="close-dialog">${L('ยกเลิก', 'Cancel')}</button><button class="btn btn-primary" type="submit">${L('บันทึก', 'Save')}</button></div></form>`;
  dialog.showModal();
  document.querySelector('#member-form').addEventListener('submit', event => {
    event.preventDefault();
    const tel = phoneDigits(document.querySelector('#member-tel').value);
    if (tel.length < 9 || tel.length > 10) return showToast(L('กรุณากรอกเบอร์โทร 9–10 หลัก', 'Enter a 9–10 digit phone number'));
    const clash = state.members.find(entry => phoneDigits(entry.phone) === tel && entry.id !== member.id);
    if (clash) return showToast(L(`เบอร์นี้เป็นของ ${clash.name} แล้ว`, `This number belongs to ${clash.name}`));
    const points = Math.max(0, Math.floor(Number(document.querySelector('#member-points').value) || 0));
    const name = document.querySelector('#member-name').value.trim();
    if (member.id) Object.assign(member, { name, phone: tel, points });
    else state.members.push({ id: `mem-${Date.now()}`, name, phone: tel, points, visits: 0, spent: 0, joined: isoDate(), lastVisit: '' });
    save(); dialog.close(); render(); showToast(L('บันทึกสมาชิกแล้ว', 'Member saved'));
    onSaved?.();
  });
}
function renderManagement(page) {
  const data = page === 'menu' ? state.menu.map(item => ({ id:item.id, name:item.name, detail:item.category, value:money(item.price), active:item.active })) : (state.records[page] || []);
  const isMenu = page === 'menu';
  const title = pageLabel(page);
  const query = (state.managementSearch || '').toLowerCase();
  const filter = state.managementFilter || 'all';
  const rows = data.filter(row => `${row.name} ${row.detail} ${row.value}`.toLowerCase().includes(query)
    && (filter === 'all' || (filter === 'active') === (row.active !== false)));
  return `<div class="page-heading"><div><h1>${esc(title)}</h1><p>${L('จัดการข้อมูลและติดตามรายการของร้าน', 'Manage and track store records')}</p></div><div class="heading-actions"><button class="btn btn-primary" data-action="add-record" data-record-page="${page}">＋ เพิ่ม${isMenu ? 'เมนู' : 'รายการ'}</button></div></div><div class="panel"><div class="toolbar"><input class="search-input" id="record-search" type="search" placeholder="ค้นหา${esc(title)}..." value="${esc(state.managementSearch || '')}"><select id="record-filter" aria-label="${L('กรองตามสถานะ', 'Filter by status')}">${[['all','ทั้งหมด'],['active','ใช้งาน'],['inactive','ปิดใช้งาน']].map(([value,label]) => `<option value="${value}" ${filter === value ? 'selected' : ''}>${label}</option>`).join('')}</select><span class="badge">${rows.length === data.length ? `${data.length} รายการ` : `${rows.length} จาก ${data.length} รายการ`}</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>${isMenu ? 'ชื่อเมนู' : 'รายการ'}</th><th>${isMenu ? 'หมวดหมู่' : 'รายละเอียด'}</th><th>${isMenu ? 'ราคา' : 'ข้อมูล'}</th><th>${L('สถานะ', 'Status')}</th><th>${L('จัดการ', 'Actions')}</th></tr></thead><tbody>${rows.map(row => `<tr><td><strong>${esc(row.name)}</strong></td><td>${esc(row.detail || '—')}</td><td>${esc(row.value || (isMenu ? money(row.price) : '—'))}</td><td><span class="badge ${row.active === false ? '' : 'green'}">${row.active === false ? 'ปิดใช้งาน' : 'ใช้งาน'}</span></td><td><div class="table-actions"><button class="btn btn-small" data-action="edit-record" data-record-page="${page}" data-record-id="${row.id}">${L('แก้ไข', 'Edit')}</button><button class="btn btn-small btn-danger" data-action="delete-record" data-record-page="${page}" data-record-id="${row.id}">${L('ลบ', 'Delete')}</button></div></td></tr>`).join('') || `<tr><td colspan="5" class="empty">${L('ไม่พบข้อมูล', 'No records found')}</td></tr>`}</tbody></table></div></div>`;
}
function addMenuItem(menu) {
  const order = getActiveOrder();
  if (!order) return;
  dialogContent.innerHTML = `<h2>${L('ตัวเลือกเพิ่มเติม', 'Options')}</h2><form id="modifier-form"><div class="form-row"><label for="modifier">${L('ระดับความเผ็ด / ตัวเลือก', 'Spice level / option')}</label><select id="modifier"><option>ปกติ</option><option>ไม่เผ็ด</option><option>เผ็ดน้อย</option><option>เผ็ดมาก</option><option>เพิ่มท็อปปิ้ง + ฿20</option></select></div><div class="form-row"><label for="item-note">${L('หมายเหตุถึงครัว', 'Note to kitchen')}</label><textarea id="item-note" rows="3" placeholder="${L('เช่น ไม่ใส่ผัก', 'e.g. no vegetables')}"></textarea></div><div class="dialog-actions"><button type="button" class="btn" data-action="close-dialog">${L('ยกเลิก', 'Cancel')}</button><button class="btn btn-primary" type="submit">เพิ่มรายการ · ${money(menu.price)}</button></div></form>`;
  dialog.showModal();
  document.querySelector('#modifier-form').addEventListener('submit', event => {
    event.preventDefault();
    const modifier = document.querySelector('#modifier').value;
    const topping = modifier.startsWith('เพิ่มท็อปปิ้ง');
    order.items.push({ id: crypto.randomUUID(), menuId: menu.id, name: menu.name, price: Number(menu.price) + (topping ? 20 : 0), quantity: 1, modifier, note: document.querySelector('#item-note').value.trim(), sent: false });
    save(); dialog.close(); render();
  }, { once: true });
}
function openOrderForTable(table) {
  let order = Object.values(state.orders).find(entry => entry.tableId === table.id);
  if (!order) {
    order = { id: table.id, tableId: table.id, name: table.name, type: 'dineIn', opened: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }), openedAt: Date.now(), items: [], prevStatus: table.status };
    state.orders[order.id] = order;
  }
  table.status = 'occupied';
  state.activeOrderId = order.id;
  state.posScreen = 'order'; state.category = 'ทั้งหมด'; state.menuSearch = '';
  save(); render();
}
function newSpecialOrder(type) {
  const id = `${type === 'delivery' ? 'D' : 'K'}-${Date.now().toString().slice(-5)}`;
  state.orders[id] = { id, tableId: null, name: type === 'delivery' ? `เดลิเวอรี่ ${id}` : `ซื้อกลับบ้าน ${id}`, type, opened: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }), openedAt: Date.now(), items: [] };
  state.activeOrderId = id; state.posScreen = 'order'; state.category = 'ทั้งหมด'; state.menuSearch = '';
  save(); render();
}
// Leaving an order with nothing on it gives the table back (keeping a reservation) and drops empty takeaway/delivery tickets.
function discardEmptyOrder() {
  const order = getActiveOrder();
  if (!order || order.items.length) return;
  if (order.tableId) {
    const table = state.tables.find(entry => entry.id === order.tableId);
    if (table) table.status = order.prevStatus === 'reserved' ? 'reserved' : 'available';
  }
  delete state.orders[order.id];
  state.activeOrderId = '';
}
function showReceipt(receipt, { reprint = false } = {}) {
  dialogContent.innerHTML = `<article class="receipt"><img class="receipt-logo" src="${BRAND.logo}" alt="MANA Group" width="536" height="468"><h2>${esc(receipt.branch || 'MANA Group')}</h2><p>ใบเสร็จรับเงินอย่างย่อ${reprint ? ' (สำเนา)' : ''}</p>${receipt.status && receipt.status !== 'paid' ? `<p class="receipt-stamp">${receipt.status === 'refund' ? 'คืนเงินแล้ว' : 'ทำลายแล้ว'}${receipt.voidReason ? ` · ${esc(receipt.voidReason)}` : ''}</p>` : ''}<p>${esc(receipt.id)}</p><p>${esc(receipt.time)}</p><div class="receipt-rule"></div>${receipt.items.map(item => `<div class="receipt-item"><span>${esc(item.name)} × ${item.quantity}</span><span>${money(item.price * item.quantity)}</span></div>`).join('')}<div class="receipt-rule"></div><div class="receipt-total"><span>ยอดสุทธิ</span><strong>${money(receipt.total)}</strong></div><p>ชำระด้วย ${paymentName(receipt.payment)}</p>${receipt.memberId ? `<p>สมาชิก ${esc(receipt.memberName)} · ได้รับ ${receipt.pointsEarned} แต้ม${receipt.pointsRedeemed ? ` · ใช้ ${receipt.pointsRedeemed} แต้ม` : ''}</p>` : ''}<div class="receipt-foot">ขอบคุณที่ใช้บริการ</div></article><div class="dialog-actions"><button class="btn btn-primary" data-action="${reprint ? 'close-dialog' : 'receipt-done'}">${reprint ? 'ปิด' : 'เสร็จสิ้น'}</button></div>`;
  dialog.showModal();
}
function recordForm(page, record = {}) {
  const isMenu = page === 'menu';
  dialogContent.innerHTML = `<h2>${record.id ? 'แก้ไขรายการ' : 'เพิ่มรายการใหม่'}</h2><form id="record-form"><input type="hidden" name="id" value="${esc(record.id || '')}"><div class="form-row"><label for="record-name">ชื่อ${isMenu ? 'เมนู' : 'รายการ'}</label><input id="record-name" name="name" required value="${esc(record.name || '')}"></div>${isMenu ? `<div class="form-row"><label for="record-category">${L('หมวดหมู่', 'Category')}</label><input id="record-category" name="detail" list="menu-categories-list" required value="${esc(record.category || record.detail || 'อาหารจานหลัก')}"><datalist id="menu-categories-list"><option>อาหารจานหลัก</option><option>ของทานเล่น</option><option>เครื่องดื่ม</option><option>ของหวาน</option></datalist></div><div class="form-row"><label for="record-price">${L('ราคา', 'Price')}</label><input id="record-price" name="price" type="number" min="0" step="1" required value="${esc(record.price ?? 0)}"></div>` : `<div class="form-row"><label for="record-detail">${L('รายละเอียด', 'Details')}</label><input id="record-detail" name="detail" value="${esc(record.detail || '')}"></div><div class="form-row"><label for="record-value">${L('ข้อมูล', 'Info')}</label><input id="record-value" name="value" value="${esc(record.value || '')}"></div>`}<div class="form-row"><label for="record-active">${L('สถานะ', 'Status')}</label><select id="record-active" name="active"><option value="true" ${record.active !== false ? 'selected' : ''}>${L('ใช้งาน', 'Active')}</option><option value="false" ${record.active === false ? 'selected' : ''}>ปิดใช้งาน${isMenu ? ' (ซ่อนจากหน้าขาย)' : ''}</option></select></div><div class="dialog-actions"><button type="button" class="btn" data-action="close-dialog">${L('ยกเลิก', 'Cancel')}</button><button class="btn btn-primary" type="submit">${L('บันทึก', 'Save')}</button></div></form>`;
  dialog.showModal();
  document.querySelector('#record-form').addEventListener('submit', event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const id = String(form.get('id') || `${page}-${Date.now()}`);
    const existing = isMenu ? state.menu.find(item => item.id === id) : (state.records[page] || []).find(item => item.id === id);
    if (isMenu) {
      const entry = { id, name: String(form.get('name')).trim(), category: String(form.get('detail')).trim(), detail: '', price: Number(form.get('price')), active: form.get('active') !== 'false' };
      if (!Number.isFinite(entry.price) || entry.price < 0) return showToast('กรุณากรอกราคาที่ถูกต้อง');
      if (existing) Object.assign(existing, entry); else state.menu.push(entry);
    } else {
      const entry = { id, name: String(form.get('name')).trim(), detail: String(form.get('detail') || '').trim(), value: String(form.get('value') || '').trim(), active: form.get('active') !== 'false' };
      if (existing) Object.assign(existing, entry); else (state.records[page] ||= []).push(entry);
    }
    save(); dialog.close(); render(); showToast('บันทึกข้อมูลแล้ว');
  }, { once: true });
}
function moveOrMergeTable() {
  const order = getActiveOrder();
  if (!order?.tableId) return showToast('รายการนี้ไม่ได้ผูกกับโต๊ะ');
  const options = state.tables.filter(table => table.id !== order.tableId).map(table => `<option value="${table.id}">${esc(table.name)} · ${tableStatus(table.status)}</option>`).join('');
  dialogContent.innerHTML = `<h2>${L('ย้ายหรือรวมโต๊ะ', 'Move or merge table')}</h2><form id="move-form"><div class="form-row"><label for="destination-table">${L('เลือกโต๊ะปลายทาง', 'Destination table')}</label><select id="destination-table">${options}</select></div><p class="eyebrow">${L('เลือกโต๊ะว่างเพื่อย้าย หรือโต๊ะที่มีลูกค้าเพื่อรวมรายการ', 'Pick a free table to move, or an occupied one to merge.')}</p><div class="dialog-actions"><button type="button" class="btn" data-action="close-dialog">${L('ยกเลิก', 'Cancel')}</button><button class="btn btn-primary" type="submit">${L('ดำเนินการ', 'Confirm')}</button></div></form>`;
  dialog.showModal();
  document.querySelector('#move-form').addEventListener('submit', event => {
    event.preventDefault();
    const target = state.tables.find(table => table.id === document.querySelector('#destination-table').value);
    if (!target) return;
    const source = state.tables.find(table => table.id === order.tableId);
    const other = Object.values(state.orders).find(item => item.tableId === target.id);
    delete state.orders[order.id];
    if (other) {
      other.items.push(...order.items);
      state.activeOrderId = other.id;
      showToast(`รวมรายการเข้ากับ ${target.name} แล้ว`);
    } else {
      Object.assign(order, { id: target.id, tableId: target.id, name: target.name, prevStatus: target.status });
      state.orders[target.id] = order;
      state.activeOrderId = target.id;
      showToast(`ย้ายไป ${target.name} แล้ว`);
    }
    if (source && source.id !== target.id) source.status = 'available';
    target.status = 'occupied'; save(); dialog.close(); render();
  }, { once: true });
}
function removeRecord(page, id) {
  if (!confirm('ยืนยันลบรายการนี้?')) return;
  if (page === 'menu') state.menu = state.menu.filter(item => item.id !== id);
  else state.records[page] = (state.records[page] || []).filter(item => item.id !== id);
  save(); render(); showToast('ลบรายการแล้ว');
}
function bindEvents() {
  document.addEventListener('click', event => {
    const target = event.target.closest('button,a,[data-add-menu],.payment-choice');
    if (!target) return;
    if (target.matches('a[href]')) {
      const href = target.getAttribute('href');
      if (href === PATHS.login || href === PATHS.forgot || href === PATHS.summary) { event.preventDefault(); go(href); }
    }
    if (target.dataset.page) { if (state.view !== target.dataset.page) { state.managementSearch = ''; state.managementFilter = 'all'; state.salesSearch = ''; state.salesStatus = 'all'; state.crmSearch = ''; } state.view = target.dataset.page; save(); render(); return; }
    if (target.dataset.salesStatus) { state.view = 'sales'; state.salesStatus = target.dataset.salesStatus; state.salesSearch = ''; save(); render(); return; }
    if (target.dataset.billReceipt) { const bill = state.bills.find(entry => entry.id === target.dataset.billReceipt); if (bill) showReceipt(bill, { reprint: true }); return; }
    if (target.dataset.billCancel) { cancelBill(target.dataset.billCancel, target.dataset.kind); return; }
    if (target.dataset.action === 'split-items') { splitByItems(); return; }
    if (target.dataset.action === 'add-member') { memberForm(); return; }
    if (target.dataset.action === 'quick-member') { memberForm({}, { phone: phoneDigits(state.memberPhone) }); return; }
    if (target.dataset.editMember) { const member = state.members.find(entry => entry.id === target.dataset.editMember); if (member) memberForm(member); return; }
    if (target.dataset.deleteMember) { const member = state.members.find(entry => entry.id === target.dataset.deleteMember); if (member && confirm(L(`ลบสมาชิก ${member.name}? แต้มคงเหลือจะหายไปด้วย`, `Delete ${member.name}? Their points will be lost.`))) { state.members = state.members.filter(entry => entry !== member); save(); render(); showToast(L('ลบสมาชิกแล้ว', 'Member deleted')); } return; }
    if (target.dataset.navGroup) { const id = target.dataset.navGroup; const group = NAV_GROUPS.find(entry => entry.id === id); state.navOpen = { ...(state.navOpen || {}), [id]: target.getAttribute('aria-expanded') !== 'true' }; if (group?.pages.includes(state.view) && state.navOpen[id] === false) showToast(L('กลุ่มที่มีหน้าปัจจุบันจะเปิดค้างไว้', 'The group with the current page stays open')); save(); render(); return; }
    if (target.dataset.lang) { state.lang = target.dataset.lang; save(); render(); return; }
    if (target.dataset.action === 'toggle-sidebar') { state.sidebarOpen = !state.sidebarOpen; render(); return; }
    if (target.dataset.action === 'demo-login') { go(PATHS.summary); return; }
    if (target.dataset.action === 'open-pos') { state.view = 'pos'; state.posScreen = 'tables'; save(); render(); return; }
    if (target.dataset.action === 'back-dashboard') { state.view = 'overview'; save(); render(); return; }
    if (target.dataset.action === 'back-tables') { discardEmptyOrder(); state.posScreen = 'tables'; save(); render(); return; }
    if (target.dataset.openOrder) { if (state.orders[target.dataset.openOrder]) { state.activeOrderId = target.dataset.openOrder; state.posScreen = 'order'; state.category = 'ทั้งหมด'; state.menuSearch = ''; save(); render(); } return; }
    if (target.dataset.action === 'back-order') { state.posScreen = 'order'; save(); render(); return; }
    if (target.dataset.action === 'new-special') { newSpecialOrder(target.dataset.type); return; }
    if (target.dataset.action === 'close-dialog' || target.dataset.action === 'receipt-done') { dialog.close(); if (target.dataset.action === 'receipt-done') { state.view = 'pos'; save(); render(); } return; }
    if (target.dataset.action === 'add-record') { recordForm(target.dataset.recordPage); return; }
    if (target.dataset.action === 'edit-record') { const page = target.dataset.recordPage; const item = page === 'menu' ? state.menu.find(row => row.id === target.dataset.recordId) : state.records[page]?.find(row => row.id === target.dataset.recordId); if (item) recordForm(page, item); return; }
    if (target.dataset.action === 'delete-record') { removeRecord(target.dataset.recordPage, target.dataset.recordId); return; }
    if (target.dataset.action === 'apply-date') {
      const start = document.querySelector('[data-date="start"]').value;
      const end = document.querySelector('[data-date="end"]').value;
      if (!start || !end) return showToast('กรุณาเลือกวันที่เริ่มต้นและสิ้นสุด');
      if (start > end) return showToast('วันที่เริ่มต้นต้องไม่อยู่หลังวันที่สิ้นสุด');
      if (datesInRange(start, end).length > 366) return showToast('เลือกช่วงวันที่ได้ไม่เกิน 1 ปี');
      state.startDate = start; state.endDate = end; save(); render(); showToast(`แสดงข้อมูล ${rangeLabel()}`); return;
    }
    if (target.dataset.action === 'apply-voucher') { state.voucher = document.querySelector('#voucher').value; state.cashReceived = 0; save(); render(); showToast(['SAVE10','WELCOME'].includes(state.voucher.trim().toUpperCase()) ? 'ใช้โค้ดส่วนลดแล้ว' : 'ไม่พบโค้ดนี้'); return; }
    if (target.dataset.action === 'send-kitchen') { const order = getActiveOrder(); if (!order?.items.length) return; order.items.forEach(item => item.sent = true); if (order.tableId) { const table = state.tables.find(entry => entry.id === order.tableId); if (table) table.status = 'occupied'; } save(); render(); showToast('ส่งรายการไปยังครัวแล้ว'); return; }
    if (target.dataset.action === 'go-checkout') { state.posScreen = 'checkout'; state.cashReceived = checkoutTotals(getActiveOrder()).total; const order = getActiveOrder(); if (order?.tableId) { const table = state.tables.find(entry => entry.id === order.tableId); if (table) table.status = 'bill'; } save(); render(); return; }
    if (target.dataset.action === 'complete-payment') { const order = getActiveOrder(); const due = checkoutTotals(order).total; if (state.payment === 'cash' && Number(state.cashReceived || due) < due) return showToast(L('จำนวนเงินรับมายังไม่ครบ', 'Cash received is less than the total')); closeOrder(); return; }
    if (target.dataset.action === 'move-table') { moveOrMergeTable(); return; }
    if (target.dataset.zone) { state.selectedZone = target.dataset.zone; render(); return; }
    if (target.dataset.table) { const table = state.tables.find(item => item.id === target.dataset.table); if (table) openOrderForTable(table); return; }
    if (target.dataset.category) { state.category = target.dataset.category; render(); return; }
    if (target.dataset.addMenu) { const item = state.menu.find(menu => menu.id === target.dataset.addMenu); if (item) addMenuItem(item); return; }
    if (target.dataset.qty !== undefined) { const order = getActiveOrder(); const item = order?.items[Number(target.dataset.qty)]; if (!item) return; item.quantity += Number(target.dataset.delta); if (item.quantity <= 0) order.items.splice(Number(target.dataset.qty), 1); save(); render(); return; }
    if (target.dataset.removeLine !== undefined) { const order = getActiveOrder(); order?.items.splice(Number(target.dataset.removeLine),1); save(); render(); return; }
    if (target.dataset.chart) { state.chartMode = target.dataset.chart; render(); return; }
    if (target.matches('.payment-choice')) { state.payment = target.querySelector('input').value; save(); render(); return; }
  });
  document.addEventListener('input', event => {
    if (event.target.id === 'menu-search') { state.menuSearch = event.target.value; renderPreservingFocus(event.target); return; }
    if (event.target.id === 'sales-search') { state.salesSearch = event.target.value; renderPreservingFocus(event.target); return; }
    if (event.target.id === 'record-search') { state.managementSearch = event.target.value; renderPreservingFocus(event.target); return; }
    if (event.target.id === 'voucher') { state.voucher = event.target.value; return; }
    if (event.target.id === 'member-phone') { state.memberPhone = event.target.value; state.redeemPoints = false; state.cashReceived = 0; renderPreservingFocus(event.target); return; }
    if (event.target.id === 'crm-search') { state.crmSearch = event.target.value; renderPreservingFocus(event.target); return; }
    if (event.target.id === 'cash') { state.cashReceived = Number(event.target.value); renderPreservingFocus(event.target); return; }
  });
  document.addEventListener('change', event => {
    if (event.target.dataset.branch) {
      const branch = event.target.dataset.branch;
      state.selectedBranches = event.target.checked ? [...new Set([...state.selectedBranches, branch])] : state.selectedBranches.filter(item => item !== branch);
      save(); render();
    }
    if (event.target.id === 'sales-status') { state.salesStatus = event.target.value; save(); render(); return; }
    if (event.target.id === 'record-filter') { state.managementFilter = event.target.value; save(); render(); return; }
    if (event.target.id === 'pos-branch') { state.posBranch = event.target.value; save(); showToast(`กำลังขายในนาม ${state.posBranch}`); return; }
    if (event.target.id === 'split-count') { state.splitCount = Number(event.target.value); render(); }
    if (event.target.id === 'redeem-points') { state.redeemPoints = event.target.checked; state.cashReceived = 0; render(); }
    if (event.target.id === 'cash') state.cashReceived = Number(event.target.value);
  });
  document.addEventListener('submit', event => {
    if (event.target.id === 'login-form') {
      event.preventDefault();
      const email = new FormData(event.target).get('email');
      if (!email || !String(email).includes('@')) { document.querySelector('#auth-message').textContent = 'กรุณากรอกอีเมลให้ถูกต้อง'; return; }
      go(PATHS.summary);
    }
    if (event.target.id === 'forgot-form') {
      event.preventDefault();
      const email = new FormData(event.target).get('email');
      if (!email || !String(email).includes('@')) { document.querySelector('#auth-message').textContent = 'กรุณากรอกอีเมลให้ถูกต้อง'; return; }
      document.querySelector('#auth-message').textContent = 'หากอีเมลนี้อยู่ในระบบ จะได้รับลิงก์สำหรับตั้งรหัสผ่านใหม่';
    }
  });
  window.addEventListener('popstate', render);
  // Real-time sync: another tab (e.g. POS at the counter) saved — take its shared data, keep this tab's own screen.
  window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const incoming = JSON.parse(event.newValue);
      for (const key of SHARED_KEYS) if (incoming[key] !== undefined) state[key] = incoming[key];
      if (state.activeOrderId && !state.orders[state.activeOrderId] && state.view === 'pos' && state.posScreen !== 'tables') {
        state.activeOrderId = ''; state.posScreen = 'tables';
        showToast(L('ออร์เดอร์นี้ถูกปิดจากอีกหน้าจอแล้ว', 'This order was closed on another screen'));
      }
      if (dialog.open) return; // don't yank a form out from under the user; the next render picks the data up
      const focused = document.activeElement;
      if (focused?.id && focused.matches('input,textarea')) renderPreservingFocus(focused); else render();
    } catch (error) { console.error('Unable to sync data from another tab.', error); }
  });
}
function renderPreservingFocus(input) {
  const id = input.id;
  const value = input.value;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  render();
  const next = document.getElementById(id);
  if (next) { next.focus(); next.value = value; if (typeof start === 'number') next.setSelectionRange(start, end); }
}
bindEvents();
render();
