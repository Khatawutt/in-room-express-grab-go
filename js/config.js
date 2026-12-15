// App-wide configuration. Change these values here only.
window.CONFIG = {
  hotelName: 'MANA Ratchayothin',

  // Daily in-room ordering hours (Asia/Bangkok) — strictly enforced
  orderHours: {
    open: '11:00',
    close: '21:30',
    timeZone: 'Asia/Bangkok',
    // Per-station last-order time (same time zone). Station ids come from Menu.stationOf().
    // Pizza stops at 21:00; everything else follows the shop close time above.
    stationCutoffs: { PIZZA: '21:00' }
  },
  etaMinutes: '20–30',
  promoWebsiteUrl: 'https://www.manabkk.com',
  promoWebsiteLabel: 'www.manabkk.com',

  // Store information
  storePhone: '0958577819',
  storePhoneDisplay: '095-857-7819',
  storeAddressTh: 'อาคาร รัชโยธิน ฮิลล์ (Ratchayothin Hills) ชั้น 1, 1799 ถนนพหลโยธิน แขวงจตุจักร เขตจตุจักร กรุงเทพฯ 10900 (ใกล้ BTS พหลโยธิน 24 / สี่แยกรัชโยธิน)',
  storeAddressEn: 'Floor 1, Ratchayothin Hills, 1799 Phahonyothin Rd, Chatuchak, Bangkok 10900 (Near BTS Phahonyothin 24)',
  storeAddressZh: 'Ratchayothin Hills 1楼, 1799 Phahonyothin Rd, Chatuchak, 曼谷 10900（近 BTS Phahonyothin 24 站）',
  googleMapsUrl: 'https://maps.google.com/?q=Mana+Ratchayothin',

  // STAGING BRANCH ONLY — never merge this file to main.
  // Orders go to the simulated staging backend (staging/server.js), NOT the live Apps Script / sheet / kitchen printers.
  // The app refuses to send unless this URL is allow-listed AND the endpoint answers ?action=whoami as environment "staging".
  environment: 'staging',
  // Opening status comes from the order backend (?action=hoursStatus); the guest's device clock is never used to decide.
  serverClock: true,
  appsScriptUrl: 'http://127.0.0.1:8787/exec',
  stagingAllowedUrls: ['http://127.0.0.1:8787/exec', 'http://localhost:8787/exec'],
  // Keep Apps Script active until the shared Supabase project is configured.
  orderBackend: 'apps-script',
  supabaseUrl: '',
  supabaseAnonKey: '',

  // Live MANA Master Database → Menu_POS_Export (Ratchayothin). Only Status "พร้อมขาย" is shown.
  // Falls back to data/menuData.json → data/menu-data.js if unavailable.
  // Must NOT point at the Express_Dining_Orders spreadsheet: its tabs hold guest orders.
  sheetCsvUrl: 'https://docs.google.com/spreadsheets/d/1MWkR54_sV-OefojejA03-qxS4Eo0apkkGXu2jNaboHk/export?format=csv&gid=20241106',

  // Static PromptPay merchant QR (Thai QR). Amount is injected at checkout.
  merchantQr: '00020101021130650016A000000677010112011501075360001028602150140000034311520303SCB5802TH530376462200716000000000050737863045E8F',

  // Payment labels written to the order sheet & printed receipts
  payBackend: {
    qr: 'Thai QR (PromptPay - slip attached)',
    alipay: 'Alipay (EDC machine at room)',
    card: 'Credit Card / บัตรเครดิต (pay at restaurant)',
    store: 'Cash / เงินสด (pay at restaurant)'
  },

  // How often to refresh cloud menu photos (ms)
  photoPollMs: 30000,

  // Dev mode → เพิ่มเมนู: Category / Subcategory exactly as written in Menu Master
  // (Apps Script accepts only pairs that already exist in the sheet).
  menuCategories: [
    ['Food Menu', 'WOK, STIR-FRY & FRIED'], ['Food Menu', 'Rice & Noodles'], ['Food Menu', 'Appetizer'],
    ['Food Menu', 'Pasta'], ['Food Menu', 'Pizza'], ['Food Menu', 'Soup & Curry'], ['Food Menu', 'Yum'],
    ['Food Menu', 'Steak'], ['Food Menu', 'Salad'], ['Food Menu', 'Grilled'],
    ['Best Sellers', 'Recommendation👍🏻'], ['Desserts & Bakery', 'Cake & Bakery'],
    ['Beverage', 'Soft drink'], ['Beverage', 'Smoothie & Blended'], ['Beverage', 'Matcha Flavor'],
    ['Beverage', 'Kombucha natural fruit tea'], ['Beverage', 'Wine'], ['Beverage', 'Beer🍺'],
    ['Beverage', 'Services'], ['Hot tea', 'hot tea'],
    ['Promotion', 'Promotion set'], ['Promotion', 'Promotion Timing'], ['Promotion', 'promotion Ceke 1free1'],
    ['ETC.', 'Dipping Sauce']
  ],

  // Free built-in Modifiers & Add-ons (auto-matched by category/item name)
  modifiers: {
    doneness: {
      id: 'doneness', type: 'single', required: true,
      label: { th: 'ระดับความสุก', en: 'Steak doneness', zh: '牛排熟度' },
      options: [
        { id: 'rare', price: 0, th: 'แรร์ (Rare)', en: 'Rare', zh: '一分熟 (Rare)' },
        { id: 'med_rare', price: 0, th: 'มีเดียมแรร์ (Medium Rare)', en: 'Medium Rare', zh: '三分熟 (Medium Rare)' },
        { id: 'medium', price: 0, th: 'มีเดียม (Medium)', en: 'Medium', zh: '五分熟 (Medium)' },
        { id: 'med_well', price: 0, th: 'มีเดียมเวล (Medium Well)', en: 'Medium Well', zh: '七分熟 (Medium Well)' },
        { id: 'well', price: 0, th: 'สุกเต็มที่ (Well Done)', en: 'Well Done', zh: '全熟 (Well Done)' }
      ]
    },
    spice: {
      id: 'spice', type: 'single', required: false,
      label: { th: 'ระดับความเผ็ด', en: 'Spice level', zh: '辣度选择' },
      options: [
        { id: 'no_spicy', price: 0, th: 'ไม่เผ็ด', en: 'Not spicy', zh: '不辣' },
        { id: 'mild', price: 0, th: 'เผ็ดน้อย', en: 'Less spicy', zh: '微辣' },
        { id: 'normal_spicy', price: 0, th: 'เผ็ดกลาง', en: 'Medium spicy', zh: '中辣' },
        { id: 'hot', price: 0, th: 'เผ็ดมาก', en: 'Extra spicy', zh: '特辣' }
      ]
    },
    sweetness: {
      id: 'sweetness', type: 'single', required: false,
      label: { th: 'ระดับความหวาน', en: 'Sweetness', zh: '甜度' },
      options: [
        { id: 'sw0', price: 0, th: 'ไม่หวาน 0%', en: '0% Sweet', zh: '无糖 0%' },
        { id: 'sw25', price: 0, th: 'หวานน้อย 25%', en: '25% Sweet', zh: '微糖 25%' },
        { id: 'sw50', price: 0, th: 'หวานกลาง 50%', en: '50% Sweet', zh: '半糖 50%' },
        { id: 'sw100', price: 0, th: 'หวานปกติ 100%', en: '100% Normal', zh: '正常糖 100%' }
      ]
    },
    ice: {
      id: 'ice', type: 'single', required: false,
      label: { th: 'น้ำแข็ง', en: 'Ice level', zh: '冰量' },
      options: [
        { id: 'ice_norm', price: 0, th: 'น้ำแข็งปกติ', en: 'Normal ice', zh: '正常冰' },
        { id: 'ice_less', price: 0, th: 'น้ำแข็งน้อย', en: 'Less ice', zh: '少冰' },
        { id: 'ice_sep', price: 0, th: 'แยกน้ำแข็ง', en: 'Ice on side', zh: '冰块分装' },
        { id: 'ice_no', price: 0, th: 'ไม่ใส่น้ำแข็ง', en: 'No ice', zh: '去冰' }
      ]
    },
    addons_thai: {
      id: 'addons_thai', type: 'multi', required: false,
      label: { th: 'เพิ่มเติม (Add-ons)', en: 'Add-ons', zh: '加料 (Add-ons)' },
      options: [
        { id: 'fried_egg', price: 20, th: 'เพิ่มไข่ดาว', en: 'Add Fried Egg', zh: '加煎蛋' },
        { id: 'omelette', price: 25, th: 'เพิ่มไข่เจียว', en: 'Add Omelette', zh: '加煎蛋卷' },
        { id: 'extra_rice', price: 25, th: 'ข้าวสวยเพิ่ม', en: 'Extra Steamed Rice', zh: '加白米饭' }
      ]
    },
    addons_pizza: {
      id: 'addons_pizza', type: 'multi', required: false,
      label: { th: 'เพิ่มท็อปปิ้ง / ซอส', en: 'Extra toppings & condiments', zh: '加配料 / 酱料' },
      options: [
        { id: 'extra_cheese', price: 40, th: 'เพิ่มชีส', en: 'Extra Cheese', zh: '加芝士' },
        { id: 'extra_parma', price: 90, th: 'เพิ่มพาร์มาแฮม', en: 'Extra Parma Ham', zh: '加帕尔马火腿' },
        { id: 'chili_oregano', price: 0, th: 'ขอซอสพริก & ออริกาโน่', en: 'Chili sauce & Oregano', zh: '配辣椒酱与牛至粉' }
      ]
    }
  }
};
