# LAN Printer Bridge

Runs the XPrinter NP80 on TCP port 9100 without requiring a browser to open raw sockets.

## Network prerequisite

Verified store printers on `192.168.5.0/24` (workstation verified on `192.168.5.243/24`):

- **BAR / RECEIPT** (Wongnai POS WP80): `192.168.5.232:9100` (`codePage: 26`, `TIS18(Thai)`). Self-test shows gateway `192.168.1.1`; set it to `192.168.5.1` in the printer web/tool so it matches the subnet (printing on the same LAN works either way).
- **PIZZA** (80mm thermal, FW `7.039PR1C`): `192.168.5.234:9100` (`codePage: 255`, `Thai`, with `cancelChineseMode: true` to exit GB18030 two-byte mode)
- **KITCHEN** (80mm thermal, FW `7.039PR1C`, same model as PIZZA): `192.168.5.233:9100` (`codePage: 255`, `Thai`, `cancelChineseMode: true`)

Confirm:

```powershell
Test-NetConnection -ComputerName 192.168.5.232 -Port 9100
Test-NetConnection -ComputerName 192.168.5.233 -Port 9100
Test-NetConnection -ComputerName 192.168.5.234 -Port 9100
```

`TcpTestSucceeded` must be `True`.

### ใบครัวภาษาไทยกลายเป็นสัญลักษณ์

บนเครื่อง KDS ให้วาง `calibrate_kitchen_thai.py` ข้าง `config.json` ที่ Bridge ใช้งาน แล้วรัน

```powershell
py -3 .\calibrate_kitchen_thai.py
```

ตรวจ IP ครัวที่แสดง แล้วตอบ `y` เพื่อพิมพ์กระดาษทดสอบหนึ่งใบ เลือกเลข CP ของบรรทัดที่อ่านว่า “ห้องทดสอบ ข้าวผัดกุ้ง น้ำเปล่า” ครบทั้งสระและวรรณยุกต์ โปรแกรมจะบันทึกเลขตารางภาษาให้ KITCHEN ถ้าไม่มีบรรทัดที่ถูก ให้กด Enter แล้วใช้ `--page N` เพื่อเพิ่มเลขตารางภาษาไทยจากใบ Self-test ของเครื่องครัว

หลังบันทึก ให้เริ่ม MANA Printer Bridge ใหม่ แล้วใช้ `/test-print` กับ `KITCHEN` เพื่อยืนยันผล ถ้าใช้ไฟล์ตั้งค่าคนละตำแหน่ง ให้ระบุ `--config` ตามด้วยพาธไฟล์นั้น

## Setup

```powershell
py -3 -m pip install -r .\tools\printer-bridge\requirements.txt
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\printer-bridge\run-bridge.ps1
```

The local `config.json` is prefilled for this printer and current Apps Script URL, and is ignored by Git.
The launcher prompts for `KDS_ACTION_TOKEN` without echoing it and passes it only as a process environment variable.
The bridge ignores existing orders created at or before `startAfter`; if it is omitted, the startup time is used to avoid printing historical orders.
`-ExecutionPolicy Bypass` applies only to this PowerShell process; it does not change the machine's persistent execution policy.

Deploy the updated `apps-script/OrderSystem.gs` as a new Apps Script version before starting the bridge.
The running deployment must support the protected `markPrinted` action. The script property `KDS_ACTION_TOKEN`
must match the value entered at the launcher prompt.

## Start hidden at Windows sign-in

Run once in a separate PowerShell window:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\printer-bridge\install-autostart.ps1
```

Enter the same `KDS_ACTION_TOKEN` when prompted. The installer stores it encrypted for the current Windows user
with DPAPI, registers the `MANA Printer Bridge` task for that user's sign-in, replaces the current visible bridge,
and starts the hidden task immediately. Python stdout/stderr are written to local ignored log files.

To remove autostart, run:

```powershell
Unregister-ScheduledTask -TaskName 'MANA Printer Bridge' -Confirm:$false
```

Health check:

```powershell
Invoke-RestMethod http://127.0.0.1:8787/health
```

## Station routing & single-print protection

- Each incoming active order is printed **once** per route and recorded immediately in local `print-ledger.json` (ignored by Git). Even if `markPrinted` fails (e.g. Apps Script not yet redeployed, wrong token, or temporary network issue), the bridge will **not** print duplicate tickets and will only retry `markPrinted` in the background.
- Items are split into station tickets (**text only, no logo**) for `KITCHEN`, `PIZZA`, and `BAR` — only stations with at least one active item in the order are printed — followed by **1 combined `RECEIPT`** ticket (with the MANA logo) containing all active items.
- Station assignment uses each item's `station` field (sent by the ordering app / stored in the `Station` column), then `stationOverrides` in `config.json`, then `data/menuData.json` + `categoryStations` (default: `Pizza` → `PIZZA`, `น้ำ` and `Cake & Bakery` → `BAR`, all other food → `KITCHEN`), with keyword fallback.
- If `PIZZA` or `BAR` is omitted from `printers` in an existing `config.json`, it automatically falls back to the `KITCHEN` printer IP/port.

## Test tickets

These commands print clearly marked test tickets directly to the selected route. They do not create or mark a real order:

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/test-print `
  -ContentType 'application/json' -Body '{"route":"KITCHEN"}'
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/test-print `
  -ContentType 'application/json' -Body '{"route":"PIZZA"}'
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/test-print `
  -ContentType 'application/json' -Body '{"route":"BAR"}'
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/test-print `
  -ContentType 'application/json' -Body '{"route":"RECEIPT"}'
```

Receipt tickets include the supplied MANA logo; station tickets (`KITCHEN`, `PIZZA`, `BAR`) omit the image to keep station prints concise.
`requirements.txt` installs Pillow, used for ESC/POS monochrome logo rasterization.

Run the local bridge tests from the repository root:

```powershell
py -3 -m unittest discover -s tools\printer-bridge -p "test_*.py" -v
```

## Thai tickets

- Station tickets (KITCHEN / PIZZA / BAR) print Thai labels like the on-screen slip: Thai dish name large, English name below, `หมายเหตุ` note, `ส่งห้อง`.
- The guest receipt prints Thai + English labels with Subtotal / Service Charge (or `ยกเว้น` while waived) / VAT 7% / TOTAL.
- Characters the printer's Thai table lacks are converted instead of printing `?` (é → e, curly quotes → straight, – → -). Thai text is never altered.
- `/test-print` adds a Thai check line (`ข้าวผัดกะเพรากุ้ง ไข่ดาว น้ำส้มคั้น ผัดไทย`). If it is garbled on paper, the printer's `codePage` in `config.json` is wrong for that printer.
