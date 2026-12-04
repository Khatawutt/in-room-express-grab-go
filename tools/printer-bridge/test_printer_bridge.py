import importlib.util
import unittest
from pathlib import Path
from unittest.mock import patch


MODULE_PATH = Path(__file__).with_name("printer_bridge.py")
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

    def test_kitchen_and_receipt_jobs_include_logo_raster(self):
        for route, label in (("KITCHEN", b"KITCHEN ORDER"), ("RECEIPT", b"GUEST RECEIPT")):
            with self.subTest(route=route):
                job = bridge.escpos_job(self.order, route)
                self.assertIn(b"\x1d\x76\x30\x00", job)
                self.assertIn(label, job)
                self.assertIn(b"TEST-1", job)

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
            self.assertFalse(bridge.order_is_after_start({"createdAt": current}))
            future = bridge.BRIDGE_STARTED_AT.replace(year=bridge.BRIDGE_STARTED_AT.year + 1).isoformat()
            self.assertTrue(bridge.order_is_after_start({"createdAt": future}))
            self.assertFalse(bridge.order_is_after_start({"createdAt": ""}))
        finally:
            if previous is not None:
                bridge.CONFIG["startAfter"] = previous


if __name__ == "__main__":
    unittest.main()
