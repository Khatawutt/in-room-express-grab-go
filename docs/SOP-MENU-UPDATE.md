# SOP: Update the In-Room Dining Menu

## Source of truth

The guest app loads the published `Menu_POS_Export` CSV from the MANA Master Database. It uses `data/menu-data.js` only when the live sheet cannot be loaded. Keep menu codes stable so that photos and existing references continue to match.

## Update menu details

1. Edit the appropriate menu row in the MANA Master Database; verify the item name, English name, price, category, and status.
2. Set the status to `พร้อมขาย` to show the item in the guest app. Check that unavailable items are not marked for sale.
3. Confirm the published CSV for the configured sheet is accessible and reflects the changes.
4. Open the ordering app and check the item, price, category, and Thai/English/Chinese labels. Confirm that the live sheet is being used rather than the offline snapshot.

## Update menu photos

Use the staff photo editor in the app to crop and upload photos. The editor requires the Apps Script `ImageUpload.gs` handler and valid `DEV_USER` / `DEV_PASS` script properties. Confirm the new image is visible after upload.

## Verify before release

1. Check the affected item on desktop and a mobile-sized screen.
2. Test checkout content without placing an unintended live order.
3. Verify that menu availability and prices are correct in the published site.
4. If the live CSV or photo service fails, report the issue and restore the service; do not silently make an unreviewed offline snapshot the new source of truth.

## FoodStory exports

The optional FoodStory scraper and its tests are under `tools/foodstory-scrape/`. Its scheduled GitHub Actions workflow is at `.github/workflows/scrape_foodstory_modal.yml`. Configure `FOODSTORY_USERNAME` and `FOODSTORY_PASSWORD` as repository Actions secrets; do not put account credentials in source files.

## Hotel Order: เปิดขาย / งดขายจาก KDS (รุ่น Development)
- เปิด KDS รัชโยธิน → **จัดการเมนู** → ค้นชื่อหรือรหัส → **งดขาย** / **เปิดขาย** → ยืนยันด้วยรหัส KDS เดิม
- บันทึกเฉพาะคอลัมน์ Status ในแท็บต้นฉบับ MANA Ratchayothin Database - Menu_Master; ไม่แก้ชื่อ ราคา รูป หรือแท็บ Export; เมนูที่เลิกขายถาวรไม่สามารถเปิดผ่านปุ่มนี้
- หน้า QR โรงแรมตรวจสถานะทุก 30 วินาทีและเมื่อกลับเข้าแอป โดยตรงจาก Apps Script; ระบบตรวจซ้ำตอนรับออเดอร์ที่มีรหัสเมนู
- หากลูกค้าเลือกไว้ก่อนงดขาย ให้แสดงคำเตือนและซ่อน QR จนกว่าจะนำรายการออก หากโอนแล้วสามารถแนบสลิปได้: เก็บเป็น Pending พร้อมข้อความตรวจสอบเมนูก่อนรับ ห้ามถือว่าเป็นการคืนเงินหรือยืนยันว่าจะทำอาหารได้
- ออเดอร์เดิมที่รับแล้วไม่แก้ไข; คิวจอง/คุกกี้ใช้ workflow เดิม
- ระบบใดที่อ่านสถานะจาก Master เดียวกันอาจเห็นการเปลี่ยนแปลงด้วย; ไม่ได้แก้ FoodStory
- ทดสอบจำลอง: `node test_menu_admin.js`, `node test_ordersystem.js`, `node test_hotel_menu_guest.js`, `node restaurant-kds/test_kds_print.js` และชุด cache/pricing/menu/source/SW
- ก่อนปล่อยจริง: ยืนยัน QR host ที่แขกใช้อยู่และ KDS ที่ร้านเปิดจริง; ให้อนุมัติการ deploy; ติดตั้งทั้ง OrderSystem.gs และ ImageUpload.gs เป็นเวอร์ชันใหม่ของ Apps Script เดิม; จากนั้นปล่อย guest/KDS ผ่าน hosting เดิมในช่วงที่ปลอดภัย ตรวจเปิด/งดขายบนเมนูที่อนุมัติ และเปิดกลับทันที ตรวจด้วยมือถือหน้า QR และยืนยันว่าออเดอร์เดิมไม่เปลี่ยน ห้ามสร้างออเดอร์/ชำระเงินจริงเพื่อ QA
- Rollback: คืน Apps Script deployment และ guest/KDS ไปเวอร์ชันก่อนหน้า; คืนเฉพาะสถานะเมนูทดสอบที่ได้รับอนุมัติ หากเปลี่ยนไว้
