# Restaurant KDS

Kitchen display for in-room dining orders.

## รับบิล → ยืนยันออเดอร์ → พิมพ์

| ขั้น | ปุ่ม | ผล |
| --- | --- | --- |
| 1 | **รับบิล** | จำไว้ในเครื่อง KDS นี้ (`localStorage: kds_received_bills`) ไม่ส่งไปหลังบ้าน สถานะยังเป็น `Pending` จึงยังไม่พิมพ์ |
| ระหว่างนั้น | **✏️ แก้ไขออเดอร์** | แก้แล้วกลับมาหน้ายืนยันของออเดอร์เดิม |
| 2 | **ยืนยันออเดอร์ & พิมพ์** | `POST {action:"acceptOrder"}` แล้ว printer bridge พิมพ์เข้า Station |

- เสียงเตือน 5 นาทีดังต่อจนกว่าจะถึงขั้นที่ 2
- ออเดอร์ที่พนักงานคีย์เองและคิวที่ชีตจองเป็น "ยืนยันแล้ว" ต้องผ่านขั้นที่ 2 เหมือนกัน
- แถบ **✏️ แก้ไขออเดอร์นี้** อยู่บนทุกการ์ดที่มีอาหาร (จองโต๊ะอย่างเดียวไม่มีรายการให้แก้)
- เวลาบนจอเป็นเวลาไทยเสมอ และเลขดิบจาก Google Sheets (เช่น `0.7916666667`) ถูกแปลงเป็น `19:00 น.`

## Bar printer

- Select **พิมพ์ Bar** on an order card to print one copy of that order.
- In the browser print dialog, select the Bar printer installed on the KDS computer.
- Printing is manual; the 5-second order refresh does not print duplicate tickets.
- Paper size and margins follow the printer driver settings on the KDS computer.
- **ยกเลิกเมนู** appears only when the order API marks a pending order as older than one hour. It asks for confirmation, records the API-provided cancellation reason, then removes the cancelled order from the active queue.
- Order items are shown one per row with the quantity aligned at the right; legacy comma-separated menu text is split into item rows when it includes quantities.

## ยกเลิกรายการลูกค้า (รายเมนู)

- ทุกเมนูที่ยัง `Pending` มีปุ่ม **✕ ยกเลิก** ท้ายแถว → ยืนยัน → ส่ง `POST {action:"cancelItem", orderId, rowIndex, token}` และบันทึกเหตุผล `ลูกค้าไม่เอาแล้ว`
- เมนูที่ยกเลิกแล้วยังแสดงในการ์ด (ขีดฆ่า + เหตุผล) และไม่ถูกพิมพ์ในใบ Bar; ถ้ายกเลิกรายการสุดท้าย ออเดอร์จะถูกยกเลิกทั้งออเดอร์
- ราคาไม่ถูกหักอัตโนมัติ — การ์ดแสดงคำเตือน "ยอดยังไม่หักอัตโนมัติ"

## ปิดรอบการขาย - สรุปรายงาน

- ปุ่ม **ปิดรอบการขาย** บนแถบด้านบนเปิดหน้าสรุป (`GET ?action=getDailySalesSummary&date=YYYY-MM-DD` ตามเวลาไทย): ยอดขายรวม, แยกช่องทางชำระเงิน, จำนวนออเดอร์สำเร็จ/ยกเลิก/ค้าง/ไม่มีราคา และรายการที่ถูกยกเลิกของวันนั้น
- **ยืนยันปิดรอบ** กดได้เมื่อไม่มีออเดอร์ค้างและทุกออเดอร์มีราคา → `POST {action:"closeDailySales", date, token}`; หลังปิด ระบบไม่รับออเดอร์ใหม่ของวันนั้น
- **พิมพ์รายงาน** พิมพ์สรุปผ่านเครื่องพิมพ์เดียวกับใบ Bar พร้อมช่องลงชื่อผู้ปิดรอบ

## รหัสผู้จัดการ (KDS Action Token)

การยกเลิกรายเมนูและการปิดรอบต้องใช้ค่า Script Property `KDS_ACTION_TOKEN` ของ Apps Script (`OrderSystem.gs` ใน repo in-room-express-grab-go) รหัสนี้ **ไม่ถูกเก็บในซอร์ส** — เครื่อง KDS จะถามรหัสครั้งแรกแล้วจำไว้ใน localStorage ของเครื่องนั้น ถ้ารหัสผิด ระบบจะลบรหัสที่จำไว้และถามใหม่ครั้งถัดไป

## ปุ่มเปิด/ปิดรับออเดอร์โรงแรม

ปุ่มซ้ายสุดบนแถบเครื่องมือ ใช้ได้เฉพาะ Supervisor/BOM โดยกรอกชื่อและรหัสหัวหน้างาน (`SUPERVISOR_CANCEL_CODE` ใน Apps Script ซึ่งต้องต่างจาก `KDS_ACTION_TOKEN`) ทุกครั้ง ระหว่างปิดรับจะมีแถบแดงค้างอยู่จนกว่าจะมีคนกดเปิด ปุ่มจะไม่แสดงถ้า Apps Script ที่ใช้งานยังเป็นรุ่นเก่า

Run the local print behavior checks with `node test_kds_print.js`.
