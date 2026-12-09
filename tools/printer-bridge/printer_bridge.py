import json
import os
import re
import socket
import sys
import threading
import time
import unicodedata
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image, ImageOps


ROOT = Path(__file__).resolve().parent
CONFIG_ARGS = [arg for arg in sys.argv[1:] if arg.lower().endswith(".json")]
CONFIG_PATH = Path(CONFIG_ARGS[0]) if CONFIG_ARGS else ROOT / "config.json"
EXAMPLE_CONFIG_PATH = ROOT / "config.example.json"

STATION_ROUTES = ("KITCHEN", "PIZZA", "BAR")
PRINT_ROUTES = ("KITCHEN", "PIZZA", "BAR", "RECEIPT")
SKIP_STATUSES = {"cancelled", "completed"}
# หัวใบและป้ายภาษาไทยให้เหมือนใบต้นฉบับบนหน้าเว็บ (ใบสั่งงาน Station / ใบเสร็จลูกค้า)
STATION_HEADERS = {
    "KITCHEN": "ครัว (KITCHEN STATION)",
    "PIZZA": "พิซซ่า (PIZZA STATION)",
    "BAR": "บาร์ เครื่องดื่ม & เค้ก (BAR STATION)",
    "RECEIPT": "ใบเสร็จลูกค้า (GUEST RECEIPT)",
}
STATION_NAMES_TH = {"KITCHEN": "ครัว", "PIZZA": "พิซซ่า", "BAR": "บาร์"}
THAI_CHAR_RE = re.compile(r"[\u0e00-\u0e7f]")
# สระบน/ล่างและวรรณยุกต์ไทย พิมพ์ซ้อนบนตัวอักษรเดิม ไม่กินความกว้างบรรทัด
THAI_COMBINING_RE = re.compile(r"[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]")
ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200d\u2060\ufeff]")
# อักขระที่ cp874 ไม่มี แปลงเป็นตัวใกล้เคียงแทนการพิมพ์ "?"
CHAR_FALLBACKS = {
    "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"',
    "\u2013": "-", "\u2014": "-", "\u2212": "-", "\u00d7": "x", "\u2026": "...",
    "\u00a0": " ", "\u3000": " ", "\uff08": "(", "\uff09": ")", "\u20ac": "EUR", "\u2022": "*",
}
DEFAULT_CATEGORY_STATIONS = {
    "pizza": "PIZZA",
    "น้ำ": "BAR",
    "cake & bakery": "BAR",
    "beverage": "BAR",
    "drinks": "BAR",
    "drink": "BAR",
}
PIZZA_RE = re.compile(r"(pizza|พิซซ่า|披萨)", re.IGNORECASE)
BAR_RE = re.compile(
    r"(\b(?:beer|singha|wine|kombucha|matcha|soda|smoothie|coffee|latte|americano|"
    r"espresso|tea|milk|cocoa|coke|sprite|water|juice|cake|brownie|mousse|pie)\b|"
    r"ginger\s*ale|ice\s*bucket|"
    r"ไวน์|คอมบูชา|มัทฉะ|โซดา|สมูทตี้|ปั่น|กาแฟ|ชาไทย|ชามะนาว|ชาเขียว|ชาเย็น|ชาร้อน|"
    r"นมสด|โกโก้|โค้ก|สไปรท์|จินเจอร์เอล|น้ำแร่|น้ำมะพร้าว|น้ำแข็ง|น้ำผลไม้|เค้ก|พาย|คอนเฟลก)",
    re.IGNORECASE,
)
CONTROL_CHARS_RE = re.compile(r"[\x00-\x1f\x7f]")
NOTE_SUFFIX_RE = re.compile(r"\s*\[[^\]]*\]\s*$")


def load_config(path=None, allow_example_fallback=True):
    target = Path(path) if path else CONFIG_PATH
    if not target.exists():
        if allow_example_fallback and EXAMPLE_CONFIG_PATH.exists():
            target = EXAMPLE_CONFIG_PATH
        else:
            raise FileNotFoundError("Missing printer bridge config: {}".format(target))
    with target.open("r", encoding="utf-8-sig") as handle:
        return json.load(handle)


def _norm_key(value):
    return re.sub(r"\s+", " ", str(value or "").strip().lower())


def load_menu_catalog(config=None):
    cfg = config if config is not None else CONFIG
    raw_path = cfg.get("menuDataPath")
    if raw_path:
        path = Path(raw_path)
        if not path.is_absolute():
            path = ROOT / path
    else:
        path = ROOT.parent.parent / "data" / "menuData.json"
    if not path.exists():
        return {}
    try:
        with path.open("r", encoding="utf-8-sig") as handle:
            data = json.load(handle)
    except (OSError, ValueError):
        return {}

    catalog = {}
    for entry in data.get("items", []):
        desc = str(entry.get("desc", "")).strip()
        if not desc:
            continue
        for field in ("id", "name", "name_th", "name_en", "name_zh"):
            key = _norm_key(entry.get(field))
            if key and key not in catalog:
                catalog[key] = desc
    return catalog


class PrintLedger:
    """Persists printed (orderId, route) pairs so a ticket is printed at most once."""

    def __init__(self, path):
        self.path = Path(path)
        self.entries = {}
        self.load()

    @staticmethod
    def _key(order_id, route):
        return "{}|{}".format(str(order_id).strip(), str(route).strip().upper())

    def load(self):
        if not self.path.exists():
            self.entries = {}
            return
        try:
            with self.path.open("r", encoding="utf-8-sig") as handle:
                raw = json.load(handle)
            self.entries = raw if isinstance(raw, dict) else {}
        except (OSError, ValueError):
            self.entries = {}

    def printed(self, order_id, route):
        return self._key(order_id, route) in self.entries

    def record(self, order_id, route, marked=False):
        key = self._key(order_id, route)
        existing = self.entries.get(key) or {}
        self.entries[key] = {
            "printedAt": existing.get("printedAt") or datetime.now(timezone.utc).isoformat(),
            "marked": bool(marked or existing.get("marked")),
        }
        self.save()

    def set_marked(self, order_id, route):
        key = self._key(order_id, route)
        existing = self.entries.get(key)
        if existing and existing.get("marked"):
            return
        self.entries[key] = {
            "printedAt": (existing or {}).get("printedAt") or datetime.now(timezone.utc).isoformat(),
            "marked": True,
        }
        self.save()

    def unmarked(self):
        result = []
        for key, info in self.entries.items():
            if not isinstance(info, dict) or info.get("marked"):
                continue
            if "|" not in key:
                continue
            order_id, route = key.rsplit("|", 1)
            if order_id and route in PRINT_ROUTES:
                result.append((order_id, route))
        return result

    def prune(self, max_age_days=14):
        now = datetime.now(timezone.utc)
        cutoff_marked = now - timedelta(days=max_age_days)
        cutoff_unmarked = now - timedelta(days=max(max_age_days * 2, 30))
        kept = {}
        for key, info in self.entries.items():
            if not isinstance(info, dict):
                continue
            raw_ts = info.get("printedAt", "")
            try:
                ts = datetime.fromisoformat(str(raw_ts).replace("Z", "+00:00"))
                if ts.tzinfo is None:
                    ts = ts.replace(tzinfo=timezone.utc)
            except (ValueError, TypeError):
                continue
            cutoff = cutoff_marked if info.get("marked") else cutoff_unmarked
            if ts >= cutoff:
                kept[key] = info
        if len(kept) != len(self.entries):
            self.entries = kept
            self.save()

    def save(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".tmp")
        with tmp.open("w", encoding="utf-8") as handle:
            json.dump(self.entries, handle, ensure_ascii=False, indent=2)
        os.replace(tmp, self.path)


CONFIG = load_config(allow_example_fallback=True)
MENU_CATALOG = load_menu_catalog(CONFIG)
BRIDGE_STARTED_AT = datetime.now().astimezone()
lock = threading.Lock()
last_error = {}
failed_attempts = {}
recent_print_timestamps = []


def ledger_path():
    path = Path(CONFIG.get("ledgerPath", "print-ledger.json"))
    return path if path.is_absolute() else ROOT / path


ledger = PrintLedger(ledger_path())


def category_station_map():
    mapping = dict(DEFAULT_CATEGORY_STATIONS)
    custom = CONFIG.get("categoryStations")
    if isinstance(custom, dict):
        for cat, station in custom.items():
            norm_station = str(station or "").strip().upper()
            if norm_station in STATION_ROUTES:
                mapping[_norm_key(cat)] = norm_station
    return mapping


def strip_item_note(name):
    return NOTE_SUFFIX_RE.sub("", str(name or "").strip()).strip()


def classify_item_station(item):
    if not isinstance(item, dict):
        return "KITCHEN"

    explicit = str(item.get("station", "")).strip().upper()
    if explicit in STATION_ROUTES:
        return explicit

    raw_name = str(item.get("name", "")).strip()
    base_name = strip_item_note(raw_name)
    norm_base = _norm_key(base_name)
    norm_id = _norm_key(item.get("id", ""))

    overrides = CONFIG.get("stationOverrides")
    if isinstance(overrides, dict):
        for pattern, target in overrides.items():
            norm_target = str(target or "").strip().upper()
            norm_pattern = _norm_key(pattern)
            if norm_target not in STATION_ROUTES or not norm_pattern:
                continue
            if norm_pattern == norm_id or norm_pattern == norm_base or norm_pattern in norm_base:
                return norm_target

    if PIZZA_RE.search(base_name):
        return "PIZZA"

    cat_map = category_station_map()
    item_cat = item.get("category") or item.get("desc")
    if item_cat:
        norm_cat = _norm_key(item_cat)
        if norm_cat in cat_map:
            return cat_map[norm_cat]
        if norm_cat != "recommend":
            return "KITCHEN"

    catalog_cat = MENU_CATALOG.get(norm_id) or MENU_CATALOG.get(norm_base)
    if not catalog_cat and "-" in base_name:
        for part in base_name.split("-"):
            catalog_cat = MENU_CATALOG.get(_norm_key(part))
            if catalog_cat:
                break
    if catalog_cat:
        norm_cat = _norm_key(catalog_cat)
        if norm_cat in cat_map:
            return cat_map[norm_cat]
        return "KITCHEN"

    if BAR_RE.search(base_name):
        return "BAR"

    return "KITCHEN"


def active_order_items(order):
    return [
        item for item in order.get("items", [])
        if str(item.get("status", "")).strip().lower() != "cancelled"
    ]


def split_order_routes(order):
    """Return [(route, items), ...] for stations that have items, followed by RECEIPT."""
    active = active_order_items(order)
    if not active:
        return []

    grouped = {station: [] for station in STATION_ROUTES}
    for item in active:
        station = classify_item_station(item)
        grouped[station].append(item)

    routes = []
    for station in STATION_ROUTES:
        if grouped[station]:
            routes.append((station, grouped[station]))
    routes.append(("RECEIPT", active))
    return routes


def resolve_printer(route):
    printers = CONFIG.get("printers", {})
    if route in printers:
        return printers[route]
    if route in STATION_ROUTES and "KITCHEN" in printers:
        return printers["KITCHEN"]
    if "DEFAULT" in printers:
        return printers["DEFAULT"]
    raise KeyError("No printer configured for route {}".format(route))


def escpos_text(value):
    text = CONTROL_CHARS_RE.sub(" ", str(value or ""))
    text = ZERO_WIDTH_RE.sub("", text)
    encoding = CONFIG.get("textEncoding", "cp874")
    out = bytearray()
    for char in text:
        try:
            encoded = char.encode(encoding)
            # 0x80-0x9F ของ Windows-874 (“ ” – … €) ไม่มีในตารางไทยของเครื่องพิมพ์ (TIS-620) จึงแปลงแทน
            if not (len(encoded) == 1 and 0x80 <= encoded[0] <= 0x9F):
                out += encoded
                continue
        except UnicodeEncodeError:
            pass
        # ไม่ใช้ NFKD กับทั้งข้อความ เพราะจะแยก "ำ" ของไทยออกเป็นสองตัว — แปลงเฉพาะตัวที่ cp874 ไม่มี เช่น é -> e
        fallback = CHAR_FALLBACKS.get(char)
        if fallback is None:
            fallback = "".join(c for c in unicodedata.normalize("NFKD", char) if not unicodedata.combining(c))
        out += fallback.encode(encoding, "replace") if fallback else b"?"
    return bytes(out)


def display_width(text):
    return len(THAI_COMBINING_RE.sub("", str(text or "")))


def split_item_name(name):
    """แยกชื่อเมนูแบบ "ชื่อไทย-English name [หมายเหตุ]" เป็น (ไทย, อังกฤษ, หมายเหตุ)."""
    text = str(name or "").strip()
    note = ""
    match = re.search(r"\s*\[([^\[\]]*)\]\s*$", text)
    if match:
        note = match.group(1).strip()
        text = text[:match.start()].strip()
    for index, char in enumerate(text):
        if char != "-":
            continue
        left, right = text[:index].strip(), text[index + 1:].strip()
        if not left or not right or THAI_CHAR_RE.search(right):
            continue
        # "ไทย-English" หรือชื่อที่ Menu Master ใส่อังกฤษทั้งสองฝั่ง เช่น "Singha-Singha Beer"
        if THAI_CHAR_RE.search(left) or _shares_word(left, right):
            return left, right, note
    return text, "", note


def _shares_word(left, right):
    words = lambda value: {w for w in re.findall(r"[a-z]{3,}", value.lower())}
    return bool(words(left) & words(right))


def wrap_line(text, width, indent=""):
    """ตัดบรรทัดตามความกว้างที่พิมพ์จริง (ไม่นับสระบน/ล่าง วรรณยุกต์) บรรทัดต่อไปย่อหน้าเท่ากันทุกเมนู."""
    raw = str(text or "")
    lead = raw[:len(raw) - len(raw.lstrip(" "))]  # ย่อหน้าบรรทัดแรก (เช่น 4 ช่องของชื่ออังกฤษ)
    words = re.sub(r"\s+", " ", raw).strip().split(" ")
    limit = max(8, width)
    lines, current = [], lead

    def room_left(line):
        return limit - display_width(line)

    def take(word, room):
        # ตัดคำยาว (ภาษาไทยไม่มีเว้นวรรค) ตามช่องที่เหลือ โดยไม่แยกสระ/วรรณยุกต์ออกจากตัวอักษร
        cut, seen = 0, 0
        for pos, char in enumerate(word):
            if not THAI_COMBINING_RE.match(char):
                if seen == room:
                    break
                seen += 1
            cut = pos + 1
        return word[:cut], word[cut:]

    for word in words:
        sep = "" if current.strip() == "" else " "
        if display_width(word) + len(sep) <= room_left(current):
            current += sep + word
            continue
        if display_width(word) <= limit - display_width(indent):
            lines.append(current)  # คำสั้นพอ — ขึ้นบรรทัดใหม่ทั้งคำ
            current = indent + word
            continue
        # คำยาวเกินหนึ่งบรรทัด — เติมบรรทัดปัจจุบันให้เต็มก่อน แล้วต่อบรรทัดถัดไป
        while word:
            sep = "" if current.strip() == "" else " "
            room = room_left(current) - len(sep)
            if room <= 0:
                lines.append(current)
                current = indent
                continue
            head, word = take(word, room)
            current += sep + head
            if word:
                lines.append(current)
                current = indent
    lines.append(current)
    return [line.rstrip() for line in lines if line.strip()] or [lead]


def money(value):
    # เงินใช้ Decimal เสมอ (ห้าม float) — ค่าว่าง/อ่านไม่ได้คืน None
    text = re.sub(r"[^\d.-]", "", str(value if value is not None else ""))
    if not text:
        return None
    try:
        return Decimal(text).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except InvalidOperation:
        return None


def money_line(label, amount, width):
    value = "{:,.2f}".format(amount)
    return label + " " * max(1, width - display_width(label) - len(value)) + value


def escpos_logo():
    logo_path = Path(CONFIG.get("logoPath", "assets/mana_logo.jpg"))
    if not logo_path.is_absolute():
        logo_path = ROOT / logo_path
    with Image.open(logo_path) as source:
        gray = ImageOps.grayscale(source)

    mark = gray.point(lambda value: 255 if value >= 105 else 0)
    bounds = mark.getbbox()
    if not bounds:
        raise ValueError("The configured logo contains no printable marks")
    mark = ImageOps.expand(ImageOps.invert(mark.crop(bounds)), border=12, fill=255)

    max_width = int(CONFIG.get("logoWidth", 448))
    if mark.width > max_width:
        height = max(1, round(mark.height * max_width / mark.width))
        mark = mark.resize((max_width, height), Image.Resampling.LANCZOS)
    bitmap = mark.point(lambda value: 0 if value < 150 else 255).convert("1")

    width_bytes = (bitmap.width + 7) // 8
    padded = Image.new("1", (width_bytes * 8, bitmap.height), 1)
    padded.paste(bitmap, (0, 0))
    raster = bytearray()
    for y in range(padded.height):
        for byte_x in range(width_bytes):
            byte = 0
            for bit in range(8):
                if padded.getpixel((byte_x * 8 + bit, y)) == 0:
                    byte |= 0x80 >> bit
            raster.append(byte)

    width_low = width_bytes & 0xFF
    width_high = (width_bytes >> 8) & 0xFF
    height_low = padded.height & 0xFF
    height_high = (padded.height >> 8) & 0xFF
    return b"\x1d\x76\x30\x00" + bytes((width_low, width_high, height_low, height_high)) + raster


def escpos_job(order, route, items=None):
    route = str(route or "").strip().upper()
    if route not in PRINT_ROUTES:
        raise ValueError("Route must be one of: {}".format(", ".join(PRINT_ROUTES)))

    try:
        printer = resolve_printer(route)
    except KeyError:
        printer = {}

    code_page = int(printer.get("codePage", CONFIG.get("codePage", 26))) & 0xFF
    cancel_chinese = bool(printer.get("cancelChineseMode", CONFIG.get("cancelChineseMode", True)))
    line_width = int(printer.get("lineWidth", CONFIG.get("lineWidth", 48)))
    divider = "-" * line_width
    selected_items = items if items is not None else active_order_items(order)

    commands = bytearray()
    commands += b"\x1b\x40"
    if cancel_chinese:
        # FS . cancels two-byte Chinese mode (e.g. GB18030) so 1-byte Thai CP874 prints cleanly.
        commands += b"\x1c\x2e"
    commands += b"\x1b\x74" + bytes((code_page,))
    commands += b"\x1b\x61\x01"
    if route == "RECEIPT":
        commands += escpos_logo()
        commands += b"\n"
    commands += b"\x1b\x45\x01\x1d\x21\x01"
    commands += escpos_text("MANA RATCHAYOTHIN") + b"\n"
    commands += b"\x1d\x21\x00\x1b\x45\x00"
    commands += b"\x1b\x61\x00"
    commands += b"\x1b\x45\x01\x1d\x21\x01"
    commands += escpos_text(STATION_HEADERS[route]) + b"\n"
    commands += b"\x1d\x21\x00\x1b\x45\x00"
    commands += escpos_text(divider) + b"\n"
    receipt = route == "RECEIPT"
    # ใบสั่งงาน Station เป็นภาษาไทยล้วนเหมือนใบต้นฉบับ ใบเสร็จลูกค้าเป็นไทยคู่อังกฤษ
    label = (lambda th, en: th + " " + en) if receipt else (lambda th, en: th)
    commands += b"\x1b\x45\x01\x1d\x21\x11"
    commands += escpos_text(label("ห้อง", "Room") + ": " + str(order.get("room", ""))) + b"\n"
    commands += b"\x1d\x21\x00\x1b\x45\x00"
    commands += escpos_text(label("ออร์เดอร์", "Order") + ": " + str(order.get("orderId", ""))) + b"\n"
    commands += escpos_text(label("เวลา", "Time") + ": " + str(order.get("time", ""))) + b"\n"
    if order.get("name"):
        commands += b"\x1b\x45\x01"
        commands += escpos_text(label("ลูกค้า", "Guest") + ": " + str(order.get("name", ""))) + b"\n"
        commands += b"\x1b\x45\x00"
    if order.get("phone"):
        commands += b"\x1b\x45\x01"
        commands += escpos_text(label("โทร", "Phone") + ": " + str(order.get("phone", ""))) + b"\n"
        commands += b"\x1b\x45\x00"
    commands += escpos_text(divider) + b"\n"

    item_count = 0
    for item in selected_items:
        if str(item.get("status", "")).strip().lower() == "cancelled":
            continue
        quantity = item.get("quantity")
        if isinstance(quantity, (int, float)) or str(quantity).isdigit():
            item_count += int(quantity)
        thai, english, note = split_item_name(item.get("name", ""))
        # รูปแบบเดียวกันทุกเมนู:
        #   บรรทัดชื่อ  : "2 x ชื่อเมนู" ตัวหนาสูงสองเท่า (ยาวเกินตัดบรรทัด ย่อหน้าตรงกับชื่อ)
        #   บรรทัดรอง   : ชื่ออังกฤษ ย่อหน้า 4 ช่อง
        #   หมายเหตุ    : ตัวหนา ย่อหน้า 4 ช่อง
        prefix = (str(quantity) if quantity not in ("", None) else "1") + " x "
        commands += b"\x1b\x45\x01\x1d\x21\x01"
        for line in wrap_line(prefix + thai, line_width, " " * len(prefix)):
            commands += escpos_text(line) + b"\n"
        commands += b"\x1d\x21\x00\x1b\x45\x00"
        if english and english.strip().lower() != thai.strip().lower():
            for line in wrap_line("    " + english, line_width, "    "):
                commands += escpos_text(line) + b"\n"
        if note:
            commands += b"\x1b\x45\x01"
            for line in wrap_line("    " + label("หมายเหตุ", "Note") + ": " + note, line_width, "      "):
                commands += escpos_text(line) + b"\n"
            commands += b"\x1b\x45\x00"
    commands += escpos_text(divider) + b"\n"

    # แสดงวิธีชำระเงินทุกใบ (ใบเสร็จลูกค้าและใบสั่งงาน Station)
    commands += b"\x1b\x45\x01"
    commands += escpos_text(label("ชำระเงิน", "Payment") + ": " + str(order.get("payment", ""))) + b"\n"
    commands += b"\x1b\x45\x00"
    if receipt:
        # ราคา ++ : แยกค่าอาหาร / Service Charge / VAT 7% (ออร์เดอร์เก่าที่ไม่มีข้อมูลนี้พิมพ์แค่ยอดรวม)
        subtotal = money(order.get("subtotal"))
        if subtotal is not None:
            service_charge = money(order.get("serviceCharge")) or Decimal("0.00")
            vat = money(order.get("vat")) or Decimal("0.00")
            sc_label = "ค่าบริการ Service Charge 10%" if service_charge > 0 else "ค่าบริการ Service Charge (ยกเว้น)"
            commands += escpos_text(money_line("ค่าอาหาร Subtotal", subtotal, line_width)) + b"\n"
            commands += escpos_text(money_line(sc_label, service_charge, line_width)) + b"\n"
            commands += escpos_text(money_line("ภาษีมูลค่าเพิ่ม VAT 7%", vat, line_width)) + b"\n"
        commands += b"\x1b\x45\x01\x1d\x21\x01"
        commands += escpos_text("ยอดรวม TOTAL: " + str(order.get("price", "") or "0") + " THB") + b"\n"
        commands += b"\x1d\x21\x00\x1b\x45\x00"
    else:
        station_name = STATION_NAMES_TH.get(route, route)
        commands += escpos_text("สเตชัน " + station_name + " (" + route + ")  รวม " + str(item_count) + " รายการ") + b"\n"
        commands += b"\x1b\x45\x01"
        commands += escpos_text("ส่งห้อง " + str(order.get("room", ""))) + b"\n"
        commands += b"\x1b\x45\x00"

    commands += b"\n\n\n"
    commands += b"\x1d\x56\x42\x00"
    return bytes(commands)


def print_route(order, route, items=None):
    route = str(route or "").strip().upper()
    printer = resolve_printer(route)
    payload = escpos_job(order, route, items=items)
    with socket.create_connection(
        (printer["ip"], int(printer["port"])),
        timeout=float(printer.get("timeoutSeconds", 5)),
    ) as connection:
        connection.sendall(payload)
    return True


def api_get_orders():
    query = urllib.parse.urlencode({"action": "getOrders"})
    with urllib.request.urlopen(CONFIG["appsScriptUrl"] + "?" + query, timeout=20) as response:
        return json.loads(response.read().decode("utf-8"))


def api_mark_printed(order_id, route):
    token_name = CONFIG.get("kdsTokenEnvVar", "MANA_KDS_ACTION_TOKEN")
    token = os.environ.get(token_name, "")
    if not token:
        raise RuntimeError("Set the {} environment variable before enabling the print bridge".format(token_name))
    payload = json.dumps({
        "action": "markPrinted",
        "orderId": order_id,
        "route": route,
        "token": token,
    }).encode("utf-8")
    request = urllib.request.Request(
        CONFIG["appsScriptUrl"],
        data=payload,
        headers={"Content-Type": "text/plain;charset=utf-8"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        return json.loads(response.read().decode("utf-8"))


def require_kds_token():
    token_name = CONFIG.get("kdsTokenEnvVar", "MANA_KDS_ACTION_TOKEN")
    if not os.environ.get(token_name):
        raise RuntimeError("Set the {} environment variable before enabling the print bridge".format(token_name))


def printer_done(order, route):
    printed = str(order.get("printed", "")).upper()
    return str(route).strip().upper() in [value.strip() for value in printed.split(",") if value.strip()]


def _parse_iso_datetime(value):
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=BRIDGE_STARTED_AT.tzinfo or timezone.utc)
    return parsed


def print_cutoff():
    if CONFIG.get("startAfter"):
        return CONFIG["startAfter"]
    catch_up = float(CONFIG.get("catchUpMinutes", 0) or 0)
    if catch_up > 0:
        return (BRIDGE_STARTED_AT - timedelta(minutes=catch_up)).isoformat()
    return BRIDGE_STARTED_AT.isoformat()


def order_is_after_start(order):
    start_after = print_cutoff()
    created_at = order.get("createdAt")
    if not start_after or not created_at:
        return False
    try:
        return _parse_iso_datetime(created_at) > _parse_iso_datetime(start_after)
    except (ValueError, TypeError):
        return False


def try_mark(order_id, route, errors=None):
    if not order_id:
        return True
    try:
        marked = api_mark_printed(order_id, route)
        if marked.get("status") != "success":
            raise RuntimeError(marked.get("message", "Failed to mark print status"))
        last_error.pop("MARK", None)
        return True
    except Exception as exc:
        last_error["MARK"] = "printed once (not reprinting), markPrinted failed: " + str(exc)
        if errors is not None:
            errors.append({"orderId": order_id, "route": route, "error": "markPrinted: " + str(exc)})
        return False


def retry_marks(errors):
    for order_id, route in ledger.unmarked():
        if try_mark(order_id, route, errors):
            ledger.set_marked(order_id, route)


def _within_rate_limit():
    limit = int(CONFIG.get("maxSlipsPerMinute", 20))
    if limit <= 0:
        return True
    now = time.monotonic()
    cutoff = now - 60.0
    while recent_print_timestamps and recent_print_timestamps[0] < cutoff:
        recent_print_timestamps.pop(0)
    if len(recent_print_timestamps) >= limit:
        return False
    recent_print_timestamps.append(now)
    return True


def poll_once():
    require_kds_token()
    result = api_get_orders()
    if result.get("status") != "success":
        return {"status": "error", "message": result.get("message", "Unknown API error")}

    printed_count = 0
    errors = []
    retry_marks(errors)
    max_attempts = int(CONFIG.get("maxFailedAttempts", 2))

    for order in result.get("orders", []):
        if not order_is_after_start(order):
            continue
        if str(order.get("status", "")).strip().lower() in SKIP_STATUSES:
            continue

        order_id = str(order.get("orderId", "")).strip()
        ledger_id = order_id or "ROW-{}".format(order.get("rowIndex", ""))
        if not ledger_id:
            continue

        for route, route_items in split_order_routes(order):
            if printer_done(order, route):
                ledger.set_marked(ledger_id, route)
                failed_attempts.pop((ledger_id, route), None)
                continue
            if ledger.printed(ledger_id, route):
                continue

            attempt_key = (ledger_id, route)
            if max_attempts > 0 and failed_attempts.get(attempt_key, 0) >= max_attempts:
                continue

            if not _within_rate_limit():
                last_error["RATE_LIMIT"] = "Paused auto-print: exceeded maxSlipsPerMinute safety cap"
                errors.append({"orderId": ledger_id, "route": route, "error": "rate_limit"})
                return {"status": "success", "printed": printed_count, "errors": errors}

            try:
                print_route(order, route, items=route_items)
            except Exception as exc:
                failed_attempts[attempt_key] = failed_attempts.get(attempt_key, 0) + 1
                errors.append({"orderId": ledger_id, "route": route, "error": "printer: " + str(exc)})
                last_error[route] = str(exc)
                continue

            # Persist locally immediately so a markPrinted error can NEVER cause a duplicate print.
            failed_attempts.pop(attempt_key, None)
            ledger.record(ledger_id, route, marked=False)
            printed_count += 1
            last_error.pop(route, None)
            if order_id:
                if try_mark(order_id, route, errors):
                    ledger.set_marked(ledger_id, route)
            else:
                ledger.set_marked(ledger_id, route)

    ledger.prune()
    return {"status": "success", "printed": printed_count, "errors": errors}


def test_print(route):
    route = str(route or "").strip().upper()
    if route not in PRINT_ROUTES:
        raise ValueError("Route must be one of: {}".format(", ".join(PRINT_ROUTES)))
    now = datetime.now().astimezone()
    sample_names = {
        "KITCHEN": "Test kitchen ticket - ไม่ใช่ออเดอร์จริง",
        "PIZZA": "Test pizza ticket - ไม่ใช่ออเดอร์จริง",
        "BAR": "Test bar ticket - ไม่ใช่ออเดอร์จริง",
        "RECEIPT": "Test receipt only - ไม่ใช่ออเดอร์จริง",
    }
    order = {
        "orderId": "PRINTER-TEST",
        "room": "TEST",
        "name": "MANA Printer Test",
        "time": now.strftime("%H:%M"),
        "items": [
            {"name": sample_names[route], "quantity": 1, "status": "Pending", "station": route if route in STATION_ROUTES else "KITCHEN"},
            # ตัวอย่างไทยครบสระบน/ล่าง วรรณยุกต์ และ "ำ" — ถ้าเครื่องตั้งตารางภาษาถูก ต้องอ่านได้ตรงตัวทุกตัวอักษร
            {"name": "ข้าวผัดกะเพรากุ้ง ไข่ดาว น้ำส้มคั้น ผัดไทย-Thai check [เผ็ดน้อย ไม่ใส่ผัก]", "quantity": 1, "status": "Pending", "station": route if route in STATION_ROUTES else "KITCHEN"},
        ],
        "payment": "Test only",
        "price": "0.00",
    }
    return print_route(order, route)


def poll_loop():
    while True:
        try:
            with lock:
                poll_once()
        except Exception as exc:
            last_error["POLL"] = str(exc)
        time.sleep(float(CONFIG.get("pollSeconds", 5)))


class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/health":
            return self.send_json(200, {
                "status": "ok",
                "lastError": last_error,
                "printCutoff": print_cutoff(),
                "unmarkedTickets": ["|".join(entry) for entry in ledger.unmarked()],
            })
        if path == "/poll":
            try:
                with lock:
                    payload = poll_once()
                return self.send_json(200, payload)
            except Exception as exc:
                return self.send_json(500, {"status": "error", "message": str(exc)})
        return self.send_json(404, {"status": "error", "message": "Not found"})

    def do_POST(self):
        if urllib.parse.urlparse(self.path).path != "/test-print":
            return self.send_json(404, {"status": "error", "message": "Not found"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > 1024:
                return self.send_json(400, {"status": "error", "message": "Invalid test request size"})
            data = json.loads(self.rfile.read(length).decode("utf-8"))
            route = str(data.get("route", "")).strip().upper()
            if route not in PRINT_ROUTES:
                return self.send_json(
                    400,
                    {"status": "error", "message": "Route must be KITCHEN, PIZZA, BAR or RECEIPT"},
                )
            test_print(route)
            return self.send_json(200, {"status": "success", "route": route, "orderId": "PRINTER-TEST"})
        except (OSError, ValueError, KeyError) as exc:
            return self.send_json(502, {"status": "error", "message": str(exc)})

    def log_message(self, format, *args):
        return


def main():
    global CONFIG, MENU_CATALOG, ledger
    CONFIG = load_config(allow_example_fallback=False)
    MENU_CATALOG = load_menu_catalog(CONFIG)
    ledger = PrintLedger(ledger_path())
    require_kds_token()
    threading.Thread(target=poll_loop, daemon=True).start()
    server = ThreadingHTTPServer(
        (CONFIG.get("listenHost", "127.0.0.1"), int(CONFIG.get("listenPort", 8787))),
        Handler,
    )
    print("Printer bridge listening on http://{}:{}/health".format(
        CONFIG.get("listenHost", "127.0.0.1"), CONFIG.get("listenPort", 8787)
    ))
    server.serve_forever()


if __name__ == "__main__":
    main()
