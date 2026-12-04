import importlib.util
import json
import sys
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch


HERE = Path(__file__).resolve().parent
MODULE_PATH = HERE / "printer_bridge.py"
TMP = Path(tempfile.mkdtemp(prefix="bridge-test-"))
CONFIG = json.loads((HERE / "config.example.json").read_text(encoding="utf-8"))
CONFIG["logoPath"] = str(HERE / "assets" / "mana_logo.jpg")
CONFIG["ledgerPath"] = str(TMP / "ledger.json")
(TMP / "config.json").write_text(json.dumps(CONFIG), encoding="utf-8")

with patch.object(sys, "argv", ["printer_bridge.py", str(TMP / "config.json")]):
    SPEC = importlib.util.spec_from_file_location("printer_bridge", MODULE_PATH)
    bridge = importlib.util.module_from_spec(SPEC)
    SPEC.loader.exec_module(bridge)


class PrinterBridgeTests(unittest.TestCase):
    def setUp(self):
        self.order = {
            "orderId": "TEST-1",
            "room": "101",
            "name": "Guest",
            "time": "12:00",
            "items": [{"name": "Tea", "quantity": 1, "status": "Pending"}],
            "payment": "Cash",
            "price": "100",
        }

    def test_only_receipt_job_includes_logo_raster(self):
        kitchen_job = bridge.escpos_job(self.order, "KITCHEN")
        receipt_job = bridge.escpos_job(self.order, "RECEIPT")

        self.assertNotIn(b"\x1d\x76\x30\x00", kitchen_job)
        self.assertIn(b"KITCHEN ORDER", kitchen_job)
        self.assertIn(b"\x1d\x76\x30\x00", receipt_job)
        self.assertIn(b"GUEST RECEIPT", receipt_job)
        self.assertIn(b"TEST-1", kitchen_job)
        self.assertIn(b"TEST-1", receipt_job)

    def test_test_print_targets_only_the_requested_printer(self):
        for route in ("KITCHEN", "RECEIPT"):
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
            cutoff = bridge.BRIDGE_STARTED_AT - timedelta(minutes=bridge.CONFIG.get("catchUpMinutes", 30))
            self.assertFalse(bridge.order_is_after_start({"createdAt": cutoff.isoformat()}))
            self.assertTrue(bridge.order_is_after_start({"createdAt": current}))
            future = bridge.BRIDGE_STARTED_AT.replace(year=bridge.BRIDGE_STARTED_AT.year + 1).isoformat()
            self.assertTrue(bridge.order_is_after_start({"createdAt": future}))
            self.assertFalse(bridge.order_is_after_start({"createdAt": ""}))
        finally:
            if previous is not None:
                bridge.CONFIG["startAfter"] = previous



class PollTests(unittest.TestCase):
    """Simulates the Apps Script API and the printer to check what reaches the bar."""

    def setUp(self):
        bridge.ledger.entries = {}
        bridge.last_error.clear()
        self.sheet_printed = {}
        self.printed = []
        self.mark_ok = True
        self.env = patch.dict("os.environ", {"MANA_KDS_ACTION_TOKEN": "t"})
        self.env.start()

    def tearDown(self):
        self.env.stop()

    def order(self, order_id, minutes_from_start=1, **extra):
        created = bridge.BRIDGE_STARTED_AT + timedelta(minutes=minutes_from_start)
        data = {
            "orderId": order_id, "room": "101", "name": "Nok", "phone": "0812345678", "time": "12:00",
            "createdAt": created.isoformat(), "status": "Pending", "payment": "Cash", "price": "690",
            "items": [{"name": "พิซซ่า-Pizza", "quantity": 1, "status": "Pending"}],
        }
        data.update(extra)
        data["printed"] = ",".join(self.sheet_printed.get(order_id, []))
        return data

    def poll(self, orders, times=3):
        def get_orders():
            return {"status": "success", "orders": [self.order(o["orderId"], **o.get("args", {})) for o in orders]}

        def mark(order_id, route):
            if not self.mark_ok:
                return {"status": "error", "message": "unknown action"}
            self.sheet_printed.setdefault(order_id, []).append(route)
            return {"status": "success"}

        with patch.object(bridge, "api_get_orders", side_effect=get_orders), \
             patch.object(bridge, "api_mark_printed", side_effect=mark), \
             patch.object(bridge, "print_route", side_effect=lambda o, r: self.printed.append((o["orderId"], r))):
            result = None
            for _ in range(times):
                result = bridge.poll_once()
            return result

    def test_new_order_prints_kitchen_and_receipt_once(self):
        self.poll([{"orderId": "A"}])
        self.assertEqual(sorted(self.printed), [("A", "KITCHEN"), ("A", "RECEIPT")])

    def test_failed_mark_does_not_reprint_and_is_retried(self):
        self.mark_ok = False
        result = self.poll([{"orderId": "B"}], times=5)
        self.assertEqual(len(self.printed), 2, "must not spam the bar printer when markPrinted fails")
        self.assertTrue(any("markPrinted" in e["error"] for e in result["errors"]))
        self.assertEqual(len(bridge.ledger.unmarked()), 2)
        self.mark_ok = True
        self.poll([{"orderId": "B"}], times=1)
        self.assertEqual(len(self.printed), 2)
        self.assertEqual(bridge.ledger.unmarked(), [])
        self.assertEqual(sorted(self.sheet_printed["B"]), ["KITCHEN", "RECEIPT"])

    def test_ledger_survives_restart(self):
        self.mark_ok = False
        self.poll([{"orderId": "R"}], times=1)
        reloaded = bridge.PrintLedger(bridge.ledger_path())
        self.assertTrue(reloaded.printed("R", "KITCHEN") and reloaded.printed("R", "RECEIPT"))

    def test_order_placed_while_bridge_was_off_still_prints(self):
        self.poll([{"orderId": "C", "args": {"minutes_from_start": -5}}])
        self.assertEqual(len(self.printed), 2)

    def test_old_orders_beyond_catch_up_window_are_ignored(self):
        self.poll([{"orderId": "OLD", "args": {"minutes_from_start": -120}}])
        self.assertEqual(self.printed, [])

    def test_cancelled_or_completed_orders_do_not_print(self):
        self.poll([{"orderId": "X", "args": {"status": "Cancelled"}}, {"orderId": "Y", "args": {"status": "Completed"}}])
        self.assertEqual(self.printed, [])

    def test_kitchen_waits_for_phone_confirmation(self):
        self.poll([{"orderId": "W", "args": {"needsConfirmation": True}}])
        self.assertEqual(self.printed, [("W", "RECEIPT")])
        self.poll([{"orderId": "W", "args": {"needsConfirmation": False, "confirmed": True}}])
        self.assertEqual(self.printed, [("W", "RECEIPT"), ("W", "KITCHEN")])

    def test_printer_offline_retries_without_marking(self):
        def offline(order, route):
            raise OSError("timed out")
        with patch.object(bridge, "api_get_orders", return_value={"status": "success", "orders": [self.order("P")]}), \
             patch.object(bridge, "api_mark_printed") as mark, patch.object(bridge, "print_route", side_effect=offline):
            result = bridge.poll_once()
        mark.assert_not_called()
        self.assertFalse(bridge.ledger.printed("P", "KITCHEN"))
        self.assertTrue(all(e["error"].startswith("printer:") for e in result["errors"]))

    def test_receipt_shows_phone_and_confirm_banner(self):
        job = bridge.escpos_job(self.order("T", needsConfirmation=True), "RECEIPT")
        self.assertIn(b"Tel: 0812345678", job)
        self.assertIn(b"CALL GUEST TO CONFIRM", job)
        self.assertIn(b"\x1bt\x1a", job)


    def test_manual_print_by_order_id(self):
        orders = {"status": "success", "orders": [self.order("MN1-ABC"), self.order("MN2-XYZ")]}
        sent = []
        with patch.object(bridge, "api_get_orders", return_value=orders), \
             patch.object(bridge, "print_route", side_effect=lambda o, r, reprint=False: sent.append((o["orderId"], r, reprint))):
            result = bridge.print_order("mn2-xyz", "BOTH")
            self.assertEqual(result["routes"], ["KITCHEN", "RECEIPT"])
            self.assertEqual(sent, [("MN2-XYZ", "KITCHEN", True), ("MN2-XYZ", "RECEIPT", True)])
            with self.assertRaises(LookupError):
                bridge.print_order("NOPE", "RECEIPT")
        self.assertIn("REPRINT".encode(), bridge.escpos_job(self.order("A"), "KITCHEN", reprint=True))


if __name__ == "__main__":
    unittest.main()
