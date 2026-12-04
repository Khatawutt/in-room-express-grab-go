import json
import os
import socket
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime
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


def escpos_text(value):
    text = str(value or "").replace("\r", " ").replace("\n", " ")
    try:
        return text.encode("cp874")
    except UnicodeEncodeError:
        return text.encode("ascii", "replace")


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


def escpos_job(order, route):
    commands = bytearray()
    commands += b"\x1b\x40"
    commands += b"\x1b\x74\x1a"
    commands += b"\x1b\x61\x01"
    if route == "RECEIPT":
        commands += escpos_logo()
        commands += b"\n"
    commands += b"\x1b\x45\x01"
    commands += escpos_text("MANA RATCHAYOTHIN") + b"\n"
    commands += b"\x1b\x45\x00"
    commands += b"\x1b\x61\x00"
    commands += escpos_text(("KITCHEN ORDER" if route == "KITCHEN" else "GUEST RECEIPT")) + b"\n"
    commands += escpos_text("-" * 32) + b"\n"
    commands += escpos_text("Order: " + order.get("orderId", "")) + b"\n"
    commands += escpos_text("Room: " + order.get("room", "") + "  Time: " + order.get("time", "")) + b"\n"
    if order.get("name"):
        commands += escpos_text("Guest: " + order.get("name", "")) + b"\n"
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


def print_route(order, route):
    printer = CONFIG["printers"][route]
    payload = escpos_job(order, route)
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


def order_is_after_start(order):
    start_after = CONFIG.get("startAfter") or BRIDGE_STARTED_AT.isoformat()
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
    for order in result.get("orders", []):
        if not order_is_after_start(order):
            continue
        for route in ("KITCHEN", "RECEIPT"):
            if printer_done(order, route):
                continue
            try:
                print_route(order, route)
                marked = api_mark_printed(order["orderId"], route)
                if marked.get("status") != "success":
                    raise RuntimeError(marked.get("message", "Failed to mark print status"))
                printed_count += 1
                last_error.pop(route, None)
            except Exception as exc:
                errors.append({"orderId": order["orderId"], "route": route, "error": str(exc)})
                last_error[route] = str(exc)
    return {"status": "success", "printed": printed_count, "errors": errors}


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
            return self.send_json(200, {"status": "ok", "lastError": last_error})
        if urllib.parse.urlparse(self.path).path == "/poll":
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
            if route not in ("KITCHEN", "RECEIPT"):
                return self.send_json(400, {"status": "error", "message": "Route must be KITCHEN or RECEIPT"})
            test_print(route)
            return self.send_json(200, {"status": "success", "route": route, "orderId": "PRINTER-TEST"})
        except (OSError, ValueError, KeyError) as exc:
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
