"""Print one kitchen test strip and save the Thai character table selected on paper."""
import argparse
import json
import os
import socket
import tempfile
from pathlib import Path


SAMPLE = "ห้องทดสอบ ข้าวผัดกุ้ง น้ำเปล่า"


def test_strip(pages, encoding):
    sample = SAMPLE.encode(encoding)
    slip = bytearray()
    for page in pages:
        # Use the same reset, single-byte mode and table selection as the bridge.
        slip.extend(b"\x1b@\x1c.\x1bt" + bytes([page]))
        slip.extend(f"KITCHEN TEST  CP {page}\n".encode("ascii"))
        slip.extend(sample + b"\n")
    slip.extend(b"\n\n\n\x1dVB\x00")
    return bytes(slip)


def calibrate(path, extra_pages):
    original = path.read_bytes()
    config = json.loads(original.decode("utf-8-sig"))
    kitchen = config["printers"]["KITCHEN"]
    current = int(kitchen.get("codePage", config.get("codePage", 26)))
    pages = list(dict.fromkeys([current, 26, 255, *extra_pages]))
    if any(page < 0 or page > 255 for page in pages):
        raise ValueError("เลขตารางภาษาต้องอยู่ในช่วง 0 ถึง 255")
    payload = test_strip(pages, config.get("textEncoding", "cp874"))
    address = (kitchen["ip"], int(kitchen["port"]))
    print(f"เครื่องครัว {address[0]}:{address[1]} | ข้อความที่ต้องอ่านได้ครบ: {SAMPLE}")
    if input("พิมพ์ใบเทียบหนึ่งใบ? [y/N] ").strip().lower() != "y":
        return
    with socket.create_connection(address, timeout=float(kitchen.get("timeoutSeconds", 5))) as printer:
        printer.sendall(payload)

    choice = input("ดูใบจากเครื่องครัว แล้วใส่เลข CP ของบรรทัดที่อ่านถูกทั้งหมด (Enter = ไม่แก้): ").strip()
    if not choice:
        return
    if not choice.isascii() or not choice.isdigit() or int(choice) not in pages:
        raise ValueError("เลือกได้เฉพาะเลข CP ที่พิมพ์บนใบนี้")
    kitchen["codePage"] = int(choice)
    kitchen["cancelChineseMode"] = True
    if path.read_bytes() != original:
        raise ValueError("ไฟล์ตั้งค่าเปลี่ยนระหว่างทดสอบ กรุณาเปิดใหม่อีกครั้ง")
    with tempfile.NamedTemporaryFile(dir=path.parent, suffix=".kitchen-tmp", delete=False) as out:
        temp = Path(out.name)
    try:
        temp.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)
    print(f"บันทึก KITCHEN CP {choice} แล้ว ให้เริ่ม MANA Printer Bridge ใหม่แล้วพิมพ์ใบ TEST ของครัว")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, default=Path(__file__).with_name("config.json"))
    parser.add_argument("--page", action="append", type=int, default=[], help="additional table from the printer self-test")
    args = parser.parse_args()
    try:
        calibrate(args.config, args.page)
    except (OSError, ValueError, KeyError, TypeError, LookupError) as exc:
        parser.exit(1, f"ตั้งค่าไม่สำเร็จ: {exc}\n")
