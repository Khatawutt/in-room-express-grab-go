import json
import os
import socket
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image, ImageOps


ROOT = Path(__file__).resolve().parent
CONFIG_ARGS = [arg for arg in __import__("sys").argv[1:] if arg.lower().endswith(".json")]
CONFIG_PATH = Path(CONFIG_ARGS[0]) if CONFIG_ARGS else ROOT / "config.json"


def load_config():
    with CONFIG_PATH.open("r", encoding="utf-8") as handle:
        return json.load(handle)


CONFIG = load_config()
BRIDGE_STARTED_AT = datetime.now().astimezone()
lock = threading.Lock()
last_error = {}

# Orders whose status means no ticket is needed any more
SKIP_STATUSES = ("cancelled", "completed")


# Local ledger of tickets already sent to a printer. It stops the bridge from re-printing the
# same order every poll when the sheet cannot be marked (old Apps Script deploy, wrong token,
# Google outage). Unmarked entries are retried with markPrinted only, never re-printed.
class PrintLedger:
    def __init__(self, path):
        self.path = path
        self.entries = {}
        try:
            with self.path.open("r", encoding="utf-8") as handle:
                self.entries = json.load(handle)
        except (OSError, ValueError):
            self.entries = {}

    @staticmethod
    def key(order_id, route):
        return str(order_id) + "|" + route

    def printed(self, order_id, route):
        return self.key(order_id, route) in self.entries

    def record(self, order_id, route, marked):
        self.entries[self.key(order_id, route)] = {
            "printedAt": datetime.now().astimezone().isoformat(),
            "marked": bool(marked),
        }
        self.save()

    def set_marked(self, order_id, route):
        entry = self.entries.get(self.key(order_id, route))
        if entry and not entry.get("marked"):
            entry["marked"] = True
            self.save()

    def unmarked(self):
        return [key.rsplit("|", 1) for key, entry in self.entries.items() if not entry.get("marked")]

    def prune(self, days=3):
        cutoff = datetime.now().astimezone() - timedelta(days=days)
        kept = {}
        for key, entry in self.entries.items():
            try:
                if datetime.fromisoformat(entry["printedAt"]) >= cutoff or not entry.get("marked"):
                    kept[key] = entry
            except (KeyError, ValueError):
                continue
        if len(kept) != len(self.entries):
            self.entries = kept
            self.save()

    def save(self):
        tmp = self.path.with_suffix(".tmp")
        with tmp.open("w", encoding="utf-8") as handle:
            json.dump(self.entries, handle)
        os.replace(tmp, self.path)


def ledger_path():
    path = Path(CONFIG.get("ledgerPath", "print-ledger.json"))
    return path if path.is_absolute() else ROOT / path


ledger = PrintLedger(ledger_path())


def escpos_text(value):
    text = str(value or "").replace("\r", " ").replace("\n", " ")
    encoding = CONFIG.get("textEncoding", "cp874")
    try:
        return text.encode(encoding)
    except UnicodeEncodeError:
        return text.encode(encoding, "replace")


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


def escpos_job(order, route, reprint=False):
    commands = bytearray()
    commands += b"\x1b\x40"
    # ESC t n: printer code page for Thai. XPrinter models differ; set "codePage" in config.json
    commands += b"\x1b\x74" + bytes((int(CONFIG.get("codePage", 26)) & 0xFF,))
    commands += b"\x1b\x61\x01"
    if route == "RECEIPT":
        commands += escpos_logo()
        commands += b"\n"
    commands += b"\x1b\x45\x01"
    commands += escpos_text("MANA RATCHAYOTHIN") + b"\n"
    commands += b"\x1b\x45\x00"
    commands += b"\x1b\x61\x00"
    commands += escpos_text(("KITCHEN ORDER" if route == "KITCHEN" else "GUEST RECEIPT")) + b"\n"
    if reprint:
        commands += b"\x1b\x45\x01" + escpos_text("** REPRINT / พิมพ์ซ้ำ **") + b"\x1b\x45\x00\n"
    commands += escpos_text("-" * 32) + b"\n"
    commands += escpos_text("Order: " + order.get("orderId", "")) + b"\n"
    commands += escpos_text("Room: " + order.get("room", "") + "  Time: " + order.get("time", "")) + b"\n"
    if order.get("name"):
        commands += escpos_text("Guest: " + order.get("name", "")) + b"\n"
    if order.get("phone"):
        commands += escpos_text("Tel: " + order.get("phone", "")) + b"\n"
    if route == "RECEIPT" and order.get("needsConfirmation"):
        commands += b"\x1b\x45\x01" + escpos_text("** CALL GUEST TO CONFIRM **") + b"\x1b\x45\x00\n"
    commands += escpos_text("-" * 32) + b"\n"

    for item in order.get("items", []):
        if str(item.get("status", "")).lower() == "cancelled":
            continue
        quantity = item.get("quantity")
        prefix = str(quantity) + " x " if quantity not in ("", None) else ""
        commands += escpos_text(prefix + item.get("name", "")) + b"\n"
    commands += escpos_text("-" * 32) + b"\n"

    if route == "RECEIPT":
        commands += escpos_text("Payment: " + order.get("payment", "")) + b"\n"
        commands += escpos_text("TOTAL: " + str(order.get("price", "") or "0") + " THB") + b"\n"
    else:
        commands += escpos_text("Please deliver to room " + order.get("room", "")) + b"\n"

    commands += b"\n\n"
    commands += b"\x1d\x56\x42\x00"
    return bytes(commands)


def print_route(order, route, reprint=False):
    printer = CONFIG["printers"][route]
    payload = escpos_job(order, route, reprint)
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
    return route in [value.strip() for value in printed.split(",") if value.strip()]


def print_cutoff():
    # Orders placed while the bridge was off still print if they are recent enough
    if CONFIG.get("startAfter"):
        return CONFIG["startAfter"]
    catch_up = float(CONFIG.get("catchUpMinutes", 30))
    return (BRIDGE_STARTED_AT - timedelta(minutes=catch_up)).isoformat()


def order_is_after_start(order):
    start_after = print_cutoff()
    created_at = order.get("createdAt")
    if not start_after or not created_at:
        return False
    try:
        return datetime.fromisoformat(created_at.replace("Z", "+00:00")) > datetime.fromisoformat(
            start_after.replace("Z", "+00:00")
        )
    except ValueError:
        return False


def poll_once():
    require_kds_token()
    result = api_get_orders()
    if result.get("status") != "success":
        return {"status": "error", "message": result.get("message", "Unknown API error")}

    printed_count = 0
    errors = []
    retry_marks(errors)
    for order in result.get("orders", []):
        if not order_is_after_start(order):
            continue
        if str(order.get("status", "")).strip().lower() in SKIP_STATUSES:
            continue
        for route in ("KITCHEN", "RECEIPT"):
            if printer_done(order, route):
                ledger.set_marked(order["orderId"], route)
                continue
            # Kitchen starts only after the restaurant phoned the guest (when the sheet supports it)
            if route == "KITCHEN" and order.get("needsConfirmation"):
                continue
            if ledger.printed(order["orderId"], route):
                continue
            try:
                print_route(order, route)
            except Exception as exc:
                errors.append({"orderId": order["orderId"], "route": route, "error": "printer: " + str(exc)})
                last_error[route] = str(exc)
                continue
            printed_count += 1
            last_error.pop(route, None)
            marked = try_mark(order["orderId"], route, errors)
            ledger.record(order["orderId"], route, marked)
    ledger.prune()
    return {"status": "success", "printed": printed_count, "errors": errors}


def try_mark(order_id, route, errors=None):
    try:
        marked = api_mark_printed(order_id, route)
        if marked.get("status") != "success":
            raise RuntimeError(marked.get("message", "Failed to mark print status"))
        last_error.pop("MARK", None)
        return True
    except Exception as exc:
        last_error["MARK"] = "printed but not marked in sheet: " + str(exc)
        if errors is not None:
            errors.append({"orderId": order_id, "route": route, "error": "markPrinted: " + str(exc)})
        return False


def retry_marks(errors=None):
    for order_id, route in ledger.unmarked():
        if try_mark(order_id, route, errors):
            ledger.set_marked(order_id, route)


def test_print(route):
    now = datetime.now().astimezone()
    order = {
        "orderId": "PRINTER-TEST",
        "room": "TEST",
        "name": "MANA Printer Test",
        "time": now.strftime("%H:%M"),
        "items": [{"name": "Test print only - ไม่ใช่ออเดอร์จริง", "quantity": 1, "status": "Pending"}],
        "payment": "Test only",
        "price": "0.00",
    }
    return print_route(order, route)


def print_order(order_id, route):
    """Manually (re)print one real order. Tickets are marked REPRINT so the kitchen does not cook twice."""
    order_id = str(order_id or "").strip()
    if not order_id:
        raise ValueError("orderId is required")
    routes = ("KITCHEN", "RECEIPT") if route == "BOTH" else (route,)
    result = api_get_orders()
    if result.get("status") != "success":
        raise RuntimeError(result.get("message", "Unknown API error"))
    matches = [o for o in result.get("orders", []) if str(o.get("orderId", "")).upper() == order_id.upper()]
    if not matches:
        raise LookupError("Order {} was not found".format(order_id))
    order = matches[0]
    for each in routes:
        print_route(order, each, reprint=True)
    return {"orderId": order.get("orderId"), "room": order.get("room"), "routes": list(routes)}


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
        if urllib.parse.urlparse(self.path).path == "/health":
            return self.send_json(200, {
                "status": "ok",
                "lastError": last_error,
                "printCutoff": print_cutoff(),
                "unmarkedTickets": ["|".join(entry) for entry in ledger.unmarked()],
            })
        if urllib.parse.urlparse(self.path).path == "/poll":
            try:
                with lock:
                    payload = poll_once()
                return self.send_json(200, payload)
            except Exception as exc:
                return self.send_json(500, {"status": "error", "message": str(exc)})
        return self.send_json(404, {"status": "error", "message": "Not found"})

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/print":
            return self.handle_print()
        if path != "/test-print":
            return self.send_json(404, {"status": "error", "message": "Not found"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > 1024:
                return self.send_json(400, {"status": "error", "message": "Invalid test request size"})
            data = json.loads(self.rfile.read(length).decode("utf-8"))
            route = str(data.get("route", "")).strip().upper()
            if route not in ("KITCHEN", "RECEIPT"):
                return self.send_json(400, {"status": "error", "message": "Route must be KITCHEN or RECEIPT"})
            test_print(route)
            return self.send_json(200, {"status": "success", "route": route, "orderId": "PRINTER-TEST"})
        except (OSError, ValueError, KeyError) as exc:
            return self.send_json(502, {"status": "error", "message": str(exc)})

    def handle_print(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > 1024:
                return self.send_json(400, {"status": "error", "message": "Invalid print request size"})
            data = json.loads(self.rfile.read(length).decode("utf-8"))
            route = str(data.get("route", "RECEIPT")).strip().upper()
            if route not in ("KITCHEN", "RECEIPT", "BOTH"):
                return self.send_json(400, {"status": "error", "message": "Route must be KITCHEN, RECEIPT or BOTH"})
            with lock:
                printed = print_order(data.get("orderId"), route)
            return self.send_json(200, dict(status="success", **printed))
        except LookupError as exc:
            return self.send_json(404, {"status": "error", "message": str(exc)})
        except (OSError, ValueError, KeyError, RuntimeError) as exc:
            return self.send_json(502, {"status": "error", "message": str(exc)})

    def log_message(self, format, *args):
        return


if __name__ == "__main__":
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
