import importlib.util
import os
import re
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch


MODULE_PATH = Path(__file__).with_name("printer_bridge.py")
SPEC = importlib.util.spec_from_file_location("printer_bridge", MODULE_PATH)
bridge = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(bridge)


class PrinterBridgeTests(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.ledger_file = Path(self.tmpdir.name) / "print-ledger.json"
        self.prev_ledger = bridge.ledger
        bridge.ledger = bridge.PrintLedger(self.ledger_file)
        bridge.last_error.clear()
        bridge.failed_attempts.clear()
        bridge.recent_print_timestamps.clear()
        self.prev_text_mode = bridge.CONFIG.get("textMode")
        bridge.CONFIG["textMode"] = "text"  # เทสต์รูปแบบข้อความเดิม (โหมดภาพมีเทสต์แยก)
        self.future_iso = (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat()
        self.order = {
            "orderId": "TEST-1",
            "room": "101",
            "name": "Guest",
            "time": "12:00",
            "createdAt": self.future_iso,
            "status": "Preparing",
            "source": "HOTEL",
            "queueNo": "H-001",
            "printed": "",
            "items": [
                {"name": "ข้าวผัดกระเพรา [Less spicy]", "quantity": 1, "status": "Preparing", "station": "KITCHEN"},
                {"name": "พิซซ่า เปปโปโรนี-Pepperoni Pizza", "quantity": 1, "status": "Preparing", "station": "PIZZA"},
                {"name": "มัทฉะลาเต้-Matcha Latte", "quantity": 2, "status": "Preparing", "station": "BAR"},
            ],
            "payment": "Cash",
            "price": "650",
        }

    def tearDown(self):
        if self.prev_text_mode is None:
            bridge.CONFIG.pop("textMode", None)
        else:
            bridge.CONFIG["textMode"] = self.prev_text_mode
        bridge.ledger = self.prev_ledger
        bridge.last_error.clear()
        bridge.failed_attempts.clear()
        bridge.recent_print_timestamps.clear()
        self.tmpdir.cleanup()

    def test_only_receipt_job_includes_logo_raster_and_stations_are_text_only(self):
        for station, header in (
            ("KITCHEN", "ครัว (KITCHEN STATION)".encode("cp874")),
            ("PIZZA", "พิซซ่า (PIZZA STATION)".encode("cp874")),
            ("BAR", "บาร์ เครื่องดื่ม & เค้ก (BAR STATION)".encode("cp874")),
        ):
            with self.subTest(station=station):
                job = bridge.escpos_job(self.order, station)
                self.assertNotIn(b"\x1d\x76\x30\x00", job)
                self.assertIn(header, job)
                self.assertIn(b"TEST-1", job)
                self.assertIn(("(" + station + ")").encode("cp874"), job)
                self.assertIn("ส่งห้อง 101".encode("cp874"), job)

        receipt_job = bridge.escpos_job(self.order, "RECEIPT")
        self.assertIn(b"\x1d\x76\x30\x00", receipt_job)
        self.assertIn("ใบเสร็จลูกค้า (GUEST RECEIPT)".encode("cp874"), receipt_job)
        self.assertIn(b"TEST-1", receipt_job)
        self.assertIn("ยอดรวม TOTAL: 650 THB".encode("cp874"), receipt_job)

    def test_per_printer_code_page_and_cancel_chinese_mode(self):
        prev_printers = bridge.CONFIG["printers"]
        try:
            bridge.CONFIG["printers"] = {
                "KITCHEN": {"ip": "192.168.5.232", "port": 9100, "codePage": 26},
                "PIZZA": {"ip": "192.168.5.234", "port": 9100, "codePage": 255, "cancelChineseMode": True},
                "BAR": {"ip": "192.168.5.232", "port": 9100, "codePage": 26, "cancelChineseMode": False},
                "RECEIPT": {"ip": "192.168.5.232", "port": 9100, "codePage": 26},
            }
            pizza_job = bridge.escpos_job(self.order, "PIZZA")
            bar_job = bridge.escpos_job(self.order, "BAR")
            self.assertIn(b"\x1b\x40\x1c\x2e\x1b\x74\xff", pizza_job)
            self.assertIn(b"\x1b\x40\x1b\x74\x1a", bar_job)
            self.assertNotIn(b"\x1c\x2e", bar_job)
        finally:
            bridge.CONFIG["printers"] = prev_printers

    def test_thai_text_preserved_when_mixed_with_non_cp874_characters(self):
        encoded = bridge.escpos_text("พิซซ่า 披萨 🍕")
        self.assertIn("พิซซ่า".encode("cp874"), encoded)
        self.assertIn(b"?", encoded)

    def test_split_order_routes_separates_items_by_station_and_combines_receipt(self):
        routes = dict(bridge.split_order_routes(self.order))
        self.assertEqual(list(routes.keys()), ["KITCHEN", "PIZZA", "BAR", "RECEIPT"])
        self.assertEqual(len(routes["KITCHEN"]), 1)
        self.assertEqual(len(routes["PIZZA"]), 1)
        self.assertEqual(len(routes["BAR"]), 1)
        self.assertEqual(len(routes["RECEIPT"]), 3)

    def test_split_order_routes_omits_empty_stations_and_cancelled_items(self):
        pizza_only = dict(
            self.order,
            items=[
                {"name": "พิซซ่าพาร์ม่าแฮมร็อกเก็ตบูราต้า-Pizza Burrata Parma", "quantity": 1, "status": "Pending"},
                {"name": "มัทฉะลาเต้-Matcha Latte", "quantity": 1, "status": "Cancelled"},
            ],
        )
        routes = bridge.split_order_routes(pizza_only)
        self.assertEqual([r for r, _ in routes], ["PIZZA", "RECEIPT"])
        self.assertEqual(len(routes[0][1]), 1)
        self.assertEqual(len(routes[1][1]), 1)

        all_cancelled = dict(
            self.order,
            items=[{"name": "Tea", "quantity": 1, "status": "Cancelled"}],
        )
        self.assertEqual(bridge.split_order_routes(all_cancelled), [])

    def test_classify_item_station_from_catalog_keywords_and_overrides(self):
        self.assertEqual(
            bridge.classify_item_station({"name": "พิซซ่าพาร์ม่าแฮมร็อกเก็ตบูราต้า-Pizza Burrata Parma [No rocket]"}),
            "PIZZA",
        )
        self.assertEqual(
            bridge.classify_item_station({"name": "ข้าวคลุกกะปิ-Shrimp Paste Fried Rice [Less spicy]"}),
            "KITCHEN",
        )
        self.assertEqual(
            bridge.classify_item_station({"name": "Singha-Singha Beer"}),
            "BAR",
        )
        self.assertEqual(
            bridge.classify_item_station({"name": "เค้กส้มหน้านิ่ม-Soft Orange Fudge Cake"}),
            "BAR",
        )
        self.assertEqual(
            bridge.classify_item_station({"name": "Unknown Soup", "station": "kitchen"}),
            "KITCHEN",
        )

        prev_overrides = bridge.CONFIG.get("stationOverrides")
        try:
            bridge.CONFIG["stationOverrides"] = {"Soft Orange Fudge Cake": "KITCHEN"}
            self.assertEqual(
                bridge.classify_item_station({"name": "เค้กส้มหน้านิ่ม-Soft Orange Fudge Cake"}),
                "KITCHEN",
            )
        finally:
            if prev_overrides is None:
                bridge.CONFIG.pop("stationOverrides", None)
            else:
                bridge.CONFIG["stationOverrides"] = prev_overrides

    def test_poll_once_prints_each_route_once_even_when_mark_printed_fails(self):
        printed_calls = []

        def fake_print(order, route, items=None):
            printed_calls.append((order["orderId"], route, len(items or [])))
            return True

        with (
            patch.dict(os.environ, {"MANA_KDS_ACTION_TOKEN": "test-token"}),
            patch.object(bridge, "api_get_orders", return_value={"status": "success", "orders": [self.order]}),
            patch.object(bridge, "print_route", side_effect=fake_print),
            patch.object(bridge, "api_mark_printed", return_value={"status": "error", "message": "unknown action"}) as mark_mock,
        ):
            first = bridge.poll_once()
            second = bridge.poll_once()
            # Simulate bridge restart: reload ledger from disk
            bridge.ledger = bridge.PrintLedger(self.ledger_file)
            third = bridge.poll_once()

        self.assertEqual(first["printed"], 4)
        self.assertEqual(second["printed"], 0)
        self.assertEqual(third["printed"], 0)
        self.assertEqual(
            printed_calls,
            [
                ("TEST-1", "KITCHEN", 1),
                ("TEST-1", "PIZZA", 1),
                ("TEST-1", "BAR", 1),
                ("TEST-1", "RECEIPT", 3),
            ],
        )
        self.assertEqual(len(bridge.ledger.unmarked()), 4)
        self.assertGreaterEqual(mark_mock.call_count, 8)

        # Once Apps Script is fixed, next poll retries markPrinted WITHOUT reprinting
        with (
            patch.dict(os.environ, {"MANA_KDS_ACTION_TOKEN": "test-token"}),
            patch.object(bridge, "api_get_orders", return_value={"status": "success", "orders": [self.order]}),
            patch.object(bridge, "print_route", side_effect=fake_print),
            patch.object(bridge, "api_mark_printed", return_value={"status": "success"}),
        ):
            fourth = bridge.poll_once()

        self.assertEqual(fourth["printed"], 0)
        self.assertEqual(len(printed_calls), 4)
        self.assertEqual(bridge.ledger.unmarked(), [])

    def test_poll_once_skips_unconfirmed_pending_scheduled_cancelled_and_completed_orders(self):
        pending = dict(self.order, orderId="ORD-PEND", status="Pending")
        scheduled = dict(self.order, orderId="ORD-SCHED", status="Scheduled")
        cancelled = dict(self.order, orderId="ORD-CANCEL", status="Cancelled")
        completed = dict(self.order, orderId="ORD-DONE", status="Completed")
        with (
            patch.dict(os.environ, {"MANA_KDS_ACTION_TOKEN": "test-token"}),
            patch.object(bridge, "api_get_orders", return_value={"status": "success", "orders": [pending, scheduled, cancelled, completed]}),
            patch.object(bridge, "print_route") as print_mock,
        ):
            res = bridge.poll_once()
        self.assertEqual(res["printed"], 0)
        print_mock.assert_not_called()

    def test_reservation_queue_ticket_and_bar_station_routing(self):
        table_only = {
            "orderId": "RT-261223-001",
            "room": "จอง RT-261223-001",
            "name": "คุณสมหญิง · โทร 0812345678",
            "phone": "0812345678",
            "time": "12:30",
            "createdAt": self.future_iso,
            "status": "Scheduled",
            "source": "RESERVATION",
            "queueNo": "R-001",
            "bookingMeta": {
                "bookingCode": "RT-261223-001", "dmy": "23/12/2026", "slot": "19:00 - 21:00",
                "guests": 4, "tables": 1, "zone": "ห้องแอร์", "preorder": False, "tableOnly": True, "assignedTable": "T05"
            },
            "items": [{"name": "📅 วันที่ 23/12/2026 เวลา 19:00 - 21:00 (4 ท่าน · ห้องแอร์) [การสั่งล่วงหน้า: ไม่ได้สั่งอาหารล่วงหน้า]", "quantity": 1, "status": "Scheduled", "station": "BAR"}],
            "payment": "จองโต๊ะล่วงหน้า · ชำระที่ร้าน (ขั้นต่ำ ฿500)",
            "price": "0",
        }
        # Confirmed table-only reservation (Scheduled or Preparing) prints ONLY 1 queue slip at BAR station
        self.assertTrue(bridge.order_is_printable_status(table_only))
        routes = bridge.split_order_routes(table_only)
        self.assertEqual([r for r, _ in routes], ["BAR"])
        job = bridge.escpos_job(table_only, "BAR")
        decoded = job.decode("cp874", "replace")
        self.assertIn("ใบคิวจองโต๊ะ (BAR STATION)", decoded)
        self.assertIn("คิว: R-001", decoded)
        self.assertIn("T05", decoded)
        # Name, phone, booking date and time are bold and double size (same as the queue number)
        big = decoded[decoded.index("\x1b\x45\x01\x1d\x21\x11ชื่อ:"):]
        big = big[:big.index("\x1d\x21\x00")]
        big_flat = re.sub(r"\s+", " ", big)
        for text in ("ชื่อ: คุณสมหญิง", "โทร: 0812345678", "วันที่จอง: 23 ธันวาคม 2569", "เวลาจอง: 19:00 - 21:00 น."):
            self.assertIn(text, big_flat)
        self.assertIn("สั่งล่วงหน้า: ไม่ได้สั่งอาหารล่วงหน้า", decoded)
        self.assertIn("ใบคิวออกที่ Bar Station (BAR)", decoded)

        # Pre-order reservation with 📅 summary row + PIZZA item:
        # - While Scheduled: prints BAR queue slip immediately (holds PIZZA/RECEIPT)
        # - Once Preparing: routes PIZZA (no fake KITCHEN for 📅 summary row), BAR, and RECEIPT
        preorder_res = {
            "orderId": "RT-261223-002",
            "room": "จอง RT-261223-002",
            "name": "คุณอารยา · โทร 0899998888",
            "phone": "0899998888",
            "time": "13:00",
            "createdAt": self.future_iso,
            "status": "Scheduled",
            "source": "RESERVATION",
            "queueNo": "R-002",
            "bookingMeta": {
                "bookingCode": "RT-261223-002", "dmy": "23/12/2026", "slot": "20:00 - 22:00",
                "guests": 4, "tables": 1, "zone": "ห้องแอร์", "preorder": True, "tableOnly": False,
                "foodTotal": 780, "depositAmount": 500
            },
            "items": [
                {"name": "📅 วันที่ 23/12/2026 เวลา 20:00 - 22:00 (4 ท่าน · ห้องแอร์) [สั่งอาหารล่วงหน้า 1 รายการ]", "quantity": 1, "status": "Scheduled", "station": "BAR"},
                {"name": "พิซซ่ามาร์เกริต้า", "quantity": 1, "status": "Scheduled", "station": "PIZZA"},
            ],
            "payment": "จองโต๊ะ + สั่งล่วงหน้า · มัดจำ ฿500",
            "price": "780",
        }
        self.assertEqual([r for r, _ in bridge.split_order_routes(preorder_res)], ["BAR"])
        preorder_preparing = dict(preorder_res, status="Preparing")
        prep_routes = dict(bridge.split_order_routes(preorder_preparing))
        self.assertEqual(list(prep_routes.keys()), ["PIZZA", "BAR", "RECEIPT"])
        self.assertEqual(len(prep_routes["PIZZA"]), 1)
        self.assertEqual(prep_routes["PIZZA"][0]["name"], "พิซซ่ามาร์เกริต้า")
        bar_pre_decoded = bridge.escpos_job(preorder_preparing, "BAR", items=prep_routes["BAR"]).decode("cp874", "replace")
        bar_pre_flat = re.sub(r"\s+", " ", bar_pre_decoded)
        self.assertIn("สั่งล่วงหน้า: สั่งอาหารล่วงหน้า (ยอด 780 THB) มัดจำ 500 THB", bar_pre_flat)
        self.assertIn("1 x พิซซ่ามาร์เกริต้า", bar_pre_decoded)
        self.assertNotIn("? ห้องแอร์", bar_pre_decoded)

        # Hotel order ticket includes Queue H-001
        hotel_job = bridge.escpos_job(self.order, "KITCHEN").decode("cp874", "replace")
        self.assertIn("คิว: H-001", hotel_job)

    def test_booking_when_reads_sheet_serial_numbers_as_thai_date_and_time(self):
        self.assertEqual(bridge.booking_when({"dmy": "31/12/2026", "slot": "0.7916666667"}), ("31 ธันวาคม 2569", "19:00 น."))
        self.assertEqual(bridge.booking_when({"dmy": "46419", "iso": "2026-12-31", "slot": "0.4791666667"}), ("1 กุมภาพันธ์ 2570", "11:30 น."))
        self.assertEqual(bridge.booking_when({"iso": "2027-01-02", "slot": "17:00 - 19:00"}), ("2 มกราคม 2570", "17:00 - 19:00 น."))
        self.assertEqual(bridge.booking_when({"dmy": "31/12/2569", "slot": ""}), ("31 ธันวาคม 2569", ""))
        self.assertEqual(bridge.booking_when({"dmy": "31/2/2027", "slot": "ช่วงเย็น"}), ("31/2/2027", "ช่วงเย็น"))
        self.assertEqual(bridge.booking_when(None), ("", ""))

    def test_resolve_printer_falls_back_to_kitchen_for_legacy_config(self):
        prev_printers = bridge.CONFIG["printers"]
        try:
            bridge.CONFIG["printers"] = {
                "KITCHEN": {"ip": "192.168.5.232", "port": 9100},
                "RECEIPT": {"ip": "192.168.5.232", "port": 9100},
            }
            self.assertEqual(bridge.resolve_printer("PIZZA")["ip"], "192.168.5.232")
            self.assertEqual(bridge.resolve_printer("BAR")["ip"], "192.168.5.232")
        finally:
            bridge.CONFIG["printers"] = prev_printers

    def test_test_print_targets_only_the_requested_route(self):
        for route in ("KITCHEN", "PIZZA", "BAR", "RECEIPT"):
            with self.subTest(route=route), patch.object(bridge, "print_route") as print_route:
                self.assertTrue(bridge.test_print(route))
                print_route.assert_called_once()
                args = print_route.call_args.args
                self.assertEqual(args[1], route)
                self.assertEqual(args[0]["orderId"], "PRINTER-TEST")

    def test_start_cutoff_defaults_to_bridge_start_time(self):
        previous = bridge.CONFIG.pop("startAfter", None)
        try:
            current = bridge.BRIDGE_STARTED_AT.isoformat()
            self.assertFalse(bridge.order_is_after_start({"createdAt": current}))
            future = bridge.BRIDGE_STARTED_AT.replace(year=bridge.BRIDGE_STARTED_AT.year + 1).isoformat()
            self.assertTrue(bridge.order_is_after_start({"createdAt": future}))
            self.assertFalse(bridge.order_is_after_start({"createdAt": ""}))
            # Naive startAfter should not raise TypeError against UTC createdAt
            bridge.CONFIG["startAfter"] = "2026-01-01T00:00:00"
            self.assertTrue(bridge.order_is_after_start({"createdAt": "2026-12-07T00:00:00Z"}))
        finally:
            bridge.CONFIG.pop("startAfter", None)
            if previous is not None:
                bridge.CONFIG["startAfter"] = previous

    def test_steak_is_never_routed_to_bar_and_control_bytes_are_stripped(self):
        self.assertEqual(bridge.classify_item_station({"name": "Wagyu Steak [Medium Rare]"}), "KITCHEN")
        self.assertEqual(bridge.classify_item_station({"name": "Salmon Steak"}), "KITCHEN")
        self.assertEqual(bridge.classify_item_station({"name": "Thai Iced Tea"}), "BAR")
        sanitized = bridge.escpos_text("Guest\x1b\x1d\x1c\x0cName")
        self.assertNotIn(b"\x1b", sanitized)
        self.assertNotIn(b"\x1d", sanitized)
        self.assertNotIn(b"\x1c", sanitized)
        self.assertNotIn(b"\x0c", sanitized)

    def test_station_tickets_include_payment_and_large_item_text(self):
        for route in ("KITCHEN", "PIZZA", "BAR", "RECEIPT"):
            job = bridge.escpos_job(self.order, route)
            self.assertIn("ชำระเงิน".encode("cp874") + (b" Payment" if route == "RECEIPT" else b"") + b": Cash", job)
            self.assertIn(b"\x1b\x45\x01\x1d\x21\x01", job)

    def test_receipt_shows_service_charge_and_vat_breakdown_with_decimal(self):
        order = dict(self.order, price="304.84", subtotal="259", serviceCharge="25.9", vat="19.94")
        receipt = bridge.escpos_job(order, "RECEIPT")
        self.assertIn(b"Subtotal", receipt)
        self.assertIn(b"Service Charge 10%", receipt)
        self.assertIn("ภาษีมูลค่าเพิ่ม VAT 7%".encode("cp874"), receipt)
        self.assertIn(b"25.90", receipt)
        self.assertIn(b"19.94", receipt)
        self.assertIn(b"TOTAL: 304.84 THB", receipt)
        waived = bridge.escpos_job(dict(order, price="277.13", serviceCharge="0", vat="18.13"), "RECEIPT")
        self.assertIn("Service Charge (ยกเว้น)".encode("cp874"), waived)
        self.assertIn(b"18.13", waived)
        self.assertNotIn(b"Service Charge", bridge.escpos_job(order, "KITCHEN"))
        legacy = bridge.escpos_job(self.order, "RECEIPT")
        self.assertNotIn(b"Service Charge", legacy)
        self.assertEqual(str(bridge.money("1,234.565")), "1234.57")
        self.assertIsNone(bridge.money(""))

    def test_kitchen_ticket_prints_thai_like_original_slip(self):
        order = dict(self.order, items=[
            {"name": "ข้าวผัดกระเพรา-Basil Fried Rice [Less spicy]", "quantity": 2, "status": "Pending", "station": "KITCHEN"},
            {"name": "แซลมอน ครีม บรูเล่-Salmon Crème Brûlée", "quantity": 1, "status": "Pending", "station": "KITCHEN"},
        ])
        job = bridge.escpos_job(order, "KITCHEN")
        decoded = job.decode("cp874", "replace")
        self.assertIn("2 x ข้าวผัดกระเพรา", decoded)
        self.assertIn("    Basil Fried Rice", decoded)
        self.assertIn("หมายเหตุ: Less spicy", decoded)
        self.assertIn("Salmon Creme Brulee", decoded)
        self.assertNotIn(b"?", job)
        self.assertIn("ห้อง: 101", decoded)
        self.assertIn("รวม 3 รายการ", decoded)
        # ไทยต้องคงเดิมทุกตัว รวม "ำ" ที่ NFKD จะแยกเป็นสองตัว
        self.assertEqual(bridge.escpos_text("น้ำ ทำ"), "น้ำ ทำ".encode("cp874"))
        self.assertEqual(bridge.escpos_text("Café “Latte” – 2×"), b'Cafe "Latte" - 2x')
        self.assertEqual(bridge.display_width("น้ำ"), 2)

    def test_every_menu_prints_in_the_same_layout(self):
        cases = {
            "ข้าวผัดกระเพรา-Basil Fried Rice": ("ข้าวผัดกระเพรา", "Basil Fried Rice"),
            "เนื้อพิคานย่าลุยไฟ-Flame-Grilled Picanha Steak": ("เนื้อพิคานย่าลุยไฟ", "Flame-Grilled Picanha Steak"),
            "Singha-Singha Beer": ("Singha", "Singha Beer"),
            "Brownie raspberry-Raspberry Brownie": ("Brownie raspberry", "Raspberry Brownie"),
            "Chocolate Mousse": ("Chocolate Mousse", ""),
            "Coca-Cola": ("Coca-Cola", ""),
        }
        for raw, (main, english) in cases.items():
            with self.subTest(name=raw):
                self.assertEqual(bridge.split_item_name(raw + " [Less ice]"), (main, english, "Less ice"))
        long_name = "พิซซ่าพาร์ม่าแฮมร็อกเก็ตบูราต้าชีสสดเตาถ่านสูตรพิเศษของเชฟประจำร้าน-Pizza Burrata Parma Ham Rocket Special"
        order = dict(self.order, items=[{"name": long_name + " [Large, Thin crust]", "quantity": 12, "status": "Pending", "station": "PIZZA"}])
        lines = [re.sub(r"\x1b[EaRt].|\x1d!.|\x1c.|\x1b@", "", line, flags=re.S) for line in bridge.escpos_job(order, "PIZZA").decode("cp874", "replace").split("\n")]
        start = next(i for i, line in enumerate(lines) if "12 x " in line)
        name_lines = lines[start:start + 6]
        # ชื่อยาวตัดบรรทัด บรรทัดต่อย่อหน้าตรงกับชื่อ (5 ช่อง = "12 x ") และไม่มีบรรทัดไหนเกิน 48 ช่อง
        self.assertTrue(any(line.startswith(" " * 5) and bridge.THAI_CHAR_RE.search(line) for line in name_lines[1:3]))
        for line in name_lines:
            clean = re.sub(r"\x1b[EaRt].|\x1d!.|\x1c.|[\x00-\x1f\ufffd]", "", line, flags=re.S)
            self.assertLessEqual(bridge.display_width(clean), 48, clean)
        self.assertTrue(any(line.startswith("    Pizza Burrata") for line in name_lines))
        self.assertTrue(any("หมายเหตุ: Large, Thin crust" in line for line in name_lines))

    def test_image_mode_prints_thai_as_raster_without_code_page_text(self):
        bridge.CONFIG["textMode"] = "image"
        self.assertEqual(bridge.text_mode(), "image")
        order = dict(self.order, items=[
            {"name": "สปาเก็ตตี้พริกแห้งเบคอน-Bacon & Dried Chilli Spaghetti", "quantity": 1, "status": "Pending", "station": "KITCHEN"},
            {"name": "เนื้อพิคานย่าลุยไฟ-Flame-Grilled Picanha Steak [Medium]", "quantity": 1, "status": "Pending", "station": "KITCHEN"},
        ], payment="Credit Card / ชำระที่ร้าน (pay at restaurant)")
        job = bridge.escpos_job(order, "KITCHEN")
        self.assertGreater(job.count(b"\x1d\x76\x30\x00"), 10)
        # ไม่มีไบต์ภาษาไทย (TIS-620 0xA1-0xFB) หลุดไปเป็นตัวอักษร — ไม่ขึ้นกับ code page ของเครื่องพิมพ์อีก
        self.assertNotIn("ครัว".encode("cp874"), job)
        self.assertNotIn(b"Bacon", job)
        self.assertTrue(job.startswith(b"\x1b\x40"))
        self.assertTrue(job.endswith(b"\x1d\x56\x42\x00"))

    def test_image_mode_lines_fit_paper_width(self):
        bridge.CONFIG["textMode"] = "image"
        ticket = bridge.Ticket("image", 48, 576)
        ticket += b"\x1b\x45\x01\x1d\x21\x01"
        ticket.line("12 x พิซซ่าพาร์ม่าแฮมร็อกเก็ตบูราต้าชีสสดเตาถ่านสูตรพิเศษของเชฟประจำร้าน", "     ")
        data = bytes(ticket.data)
        rasters = data.split(b"\x1d\x76\x30\x00")[1:]
        self.assertGreaterEqual(len(rasters), 2)  # ชื่อยาวตัดเป็นหลายบรรทัด
        for raster in rasters:
            self.assertEqual(raster[0] + raster[1] * 256, 72)  # 576 จุด = 72 ไบต์ต่อแถว

    def test_failed_printer_attempts_are_capped_to_prevent_infinite_loop(self):
        with (
            patch.dict(os.environ, {"MANA_KDS_ACTION_TOKEN": "test-token"}),
            patch.object(bridge, "api_get_orders", return_value={"status": "success", "orders": [self.order]}),
            patch.object(bridge, "print_route", side_effect=OSError("printer timeout")) as print_mock,
        ):
            bridge.poll_once()
            bridge.poll_once()
            bridge.poll_once()
            bridge.poll_once()
        # 4 routes * max 2 failed attempts = 8 total calls (NEVER loops infinitely!)
        self.assertEqual(print_mock.call_count, 8)

    def test_load_config_accepts_utf8_bom_from_windows_powershell(self):
        bom_cfg = Path(self.tmpdir.name) / "bom-config.json"
        bom_cfg.write_bytes(b"\xef\xbb\xbf" + b'{"listenPort": 8787, "printers": {}}')
        loaded = bridge.load_config(bom_cfg, allow_example_fallback=False)
        self.assertEqual(loaded["listenPort"], 8787)

    def test_pending_orders_never_print_even_if_config_disables_flag(self):
        prev_only = bridge.CONFIG.get("printOnlyAccepted")
        prev_statuses = bridge.CONFIG.get("printOnStatuses")
        try:
            bridge.CONFIG["printOnlyAccepted"] = False
            bridge.CONFIG["printOnStatuses"] = ["pending", "preparing"]
            pending_order = dict(self.order, orderId="PEND-LOCK-1", status="Pending")
            self.assertIn("pending", bridge.SKIP_STATUSES)
            with (
                patch.dict(os.environ, {"MANA_KDS_ACTION_TOKEN": "test-token"}),
                patch.object(bridge, "api_get_orders", return_value={"status": "success", "orders": [pending_order]}),
                patch.object(bridge, "print_route") as print_mock,
            ):
                bridge.poll_once()
            self.assertEqual(print_mock.call_count, 0)
        finally:
            bridge.CONFIG["printOnlyAccepted"] = prev_only
            bridge.CONFIG["printOnStatuses"] = prev_statuses

    def test_amended_order_prints_banner_and_reprints_once_per_edit_version(self):
        edited_v1 = dict(
            self.order,
            orderId="MN-EDIT-1",
            status="Preparing",
            editVersion=1,
            editNote="เปลี่ยนเป็นข้าวผัดปูแทน",
            editedAt=self.future_iso,
        )
        job_k = bridge.escpos_job(edited_v1, "KITCHEN").decode("cp874", "replace")
        self.assertIn("แก้ไขออเดอร์ครั้งที่ 1", job_k)
        self.assertIn("หมายเหตุแก้ไข: เปลี่ยนเป็นข้าวผัดปูแทน", job_k)
        job_r = bridge.escpos_job(edited_v1, "RECEIPT").decode("cp874", "replace")
        self.assertIn("(AMENDED)", job_r)

        printed_keys = []

        def fake_print(order, route, items=None):
            printed_keys.append((bridge.ledger_order_key(order), route))

        with (
            patch.dict(os.environ, {"MANA_KDS_ACTION_TOKEN": "test-token"}),
            patch.object(bridge, "api_get_orders", return_value={"status": "success", "orders": [edited_v1]}),
            patch.object(bridge, "print_route", side_effect=fake_print),
            patch.object(bridge, "api_mark_printed"),
        ):
            bridge.poll_once()
            bridge.poll_once()
        self.assertEqual(len(printed_keys), 4)
        self.assertTrue(all(k == "MN-EDIT-1#v1" for k, _ in printed_keys))

        edited_v2 = dict(edited_v1, editVersion=2, printed="")
        printed_keys.clear()
        with (
            patch.dict(os.environ, {"MANA_KDS_ACTION_TOKEN": "test-token"}),
            patch.object(bridge, "api_get_orders", return_value={"status": "success", "orders": [edited_v2]}),
            patch.object(bridge, "print_route", side_effect=fake_print),
            patch.object(bridge, "api_mark_printed"),
        ):
            bridge.poll_once()
        self.assertEqual(len(printed_keys), 4)
        self.assertTrue(all(k == "MN-EDIT-1#v2" for k, _ in printed_keys))

    def test_order_is_after_start_checks_edited_at(self):
        previous = bridge.CONFIG.pop("startAfter", None)
        try:
            old_created = "2020-01-01T00:00:00Z"
            future_edit = bridge.BRIDGE_STARTED_AT.replace(year=bridge.BRIDGE_STARTED_AT.year + 1).isoformat()
            self.assertFalse(bridge.order_is_after_start({"createdAt": old_created}))
            self.assertTrue(bridge.order_is_after_start({"createdAt": old_created, "editedAt": future_edit}))
        finally:
            if previous is not None:
                bridge.CONFIG["startAfter"] = previous


if __name__ == "__main__":
    unittest.main()
