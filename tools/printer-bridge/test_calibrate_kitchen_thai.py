import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from calibrate_kitchen_thai import SAMPLE, calibrate


class KitchenCalibrationTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.path = Path(self.directory.name) / "config.json"
        self.original = {"printers": {
            "KITCHEN": {"ip": "127.0.0.1", "port": 9100},
            "BAR": {"ip": "127.0.0.2", "port": 9100, "codePage": 26},
            "RECEIPT": {"ip": "127.0.0.2", "port": 9100, "codePage": 26}
        }}
        self.path.write_text(json.dumps(self.original), encoding="utf-8-sig")

    def test_one_plain_text_strip_and_only_selected_kitchen_profile_changes(self):
        with patch("socket.create_connection") as connect, patch("builtins.input", side_effect=["y", "255"]):
            calibrate(self.path, [26])
        connect.assert_called_once_with(("127.0.0.1", 9100), timeout=5)
        send = connect.return_value.__enter__.return_value.sendall
        send.assert_called_once()
        slip = send.call_args.args[0]
        self.assertEqual(slip.count(SAMPLE.encode("cp874")), 2)
        self.assertEqual(slip.count(b"\x1dVB\x00"), 1)
        self.assertNotIn(b"\x1dv0", slip)
        for page in (26, 255):
            self.assertIn(b"\x1b@\x1c.\x1bt" + bytes([page]) + f"KITCHEN TEST  CP {page}\n".encode(), slip)
        expected = self.original
        expected["printers"]["KITCHEN"].update(codePage=255, cancelChineseMode=True)
        self.assertEqual(json.loads(self.path.read_text(encoding="utf-8")), expected)

    def test_no_match_or_wrong_selection_preserves_original_bytes(self):
        original = self.path.read_bytes()
        with patch("socket.create_connection"), patch("builtins.input", side_effect=["y", "", "y", "123"]):
            calibrate(self.path, [])
            with self.assertRaises(ValueError):
                calibrate(self.path, [])
        self.assertEqual(self.path.read_bytes(), original)
