# LAN Printer Bridge

Runs the XPrinter NP80 on TCP port 9100 without requiring a browser to open raw sockets.

## Network prerequisite

The printer is at `192.168.5.232`. The workstation was verified on `192.168.5.243/24`,
and TCP access to `192.168.5.232:9100` succeeded.

Confirm:

```powershell
Test-NetConnection -ComputerName 192.168.5.232 -Port 9100
```

`TcpTestSucceeded` must be `True`.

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

## Test tickets

These commands print clearly marked test tickets directly to the selected route. They do not create or mark a real order:

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/test-print `
  -ContentType 'application/json' -Body '{"route":"KITCHEN"}'
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/test-print `
  -ContentType 'application/json' -Body '{"route":"RECEIPT"}'
```

Receipt tickets include the supplied MANA logo; kitchen tickets omit the image to keep the kitchen print concise.
`requirements.txt` installs Pillow, used for ESC/POS monochrome logo rasterization.

Run the local bridge tests from the repository root:

```powershell
py -3 -m unittest discover -s tools\printer-bridge -p "test_*.py" -v
```

## Print or reprint an order

Use the Order ID from the sheet, KDS or the guest receipt (e.g. `MN261204-1230-ABC`, not case-sensitive).
Tickets are marked `** REPRINT **` so the kitchen does not cook twice.

```powershell
.\tools\printer-bridge\print-order.ps1 MN261204-1230-ABC                 # guest bill (RECEIPT)
.\tools\printer-bridge\print-order.ps1 MN261204-1230-ABC -Route KITCHEN  # kitchen ticket
.\tools\printer-bridge\print-order.ps1 MN261204-1230-ABC -Route BOTH     # both
```

Without the script:

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/print `
  -ContentType 'application/json' -Body '{"orderId":"MN261204-1230-ABC","route":"RECEIPT"}'
```

To make the bridge check for new orders right away instead of waiting 5 seconds: `Invoke-RestMethod http://127.0.0.1:8787/poll`

## Troubleshooting: bills not printing at the bar

Run these on the bar workstation, in order:

| # | Check | Command | Expected |
|---|---|---|---|
| 1 | Printer power, paper, cover closed, network cable | — | Green light, no blinking error |
| 2 | Printer reachable | `Test-NetConnection 192.168.5.232 -Port 9100` | `TcpTestSucceeded : True` |
| 3 | Bridge running | `Invoke-RestMethod http://127.0.0.1:8787/health` | `status: ok` |
| 4 | Print path works | `test-print` command above with `RECEIPT` | A TEST ticket prints |
| 5 | Read `lastError` from step 3 | — | Empty |

What `lastError` means:

| Key / message | Meaning | Fix |
|---|---|---|
| `KITCHEN` / `RECEIPT`: `timed out`, `refused` | Printer unreachable | Steps 1–2; the printer IP may have changed (set it in `config.json`) |
| `POLL`: `Set the MANA_KDS_ACTION_TOKEN…` | Bridge started without the token | Start with `run-bridge.ps1`, or rerun `install-autostart.ps1` |
| `POLL`: HTTP / URL errors | Apps Script URL wrong or Google unreachable | Check `appsScriptUrl` in `config.json` matches the current deployment |
| `MARK`: `unknown action` | Apps Script deployment is older than `markPrinted` | Deploy `OrderSystem.gs` as a **New version** |
| `MARK`: `KDS authorization failed` | Token differs from Script Properties | Rerun `install-autostart.ps1` with the correct token |

`unmarkedTickets` in `/health` lists tickets that **did print** but could not be recorded in the sheet.
The bridge never re-prints them; it retries only the sheet update.

Printing rules:
- Orders placed up to `catchUpMinutes` (default 30) before the bridge started still print, so a restart does not lose orders. Set `startAfter` to override.
- Cancelled and completed orders are skipped.
- When the Apps Script version requires phone confirmation (`needsConfirmation`), the RECEIPT ticket prints immediately (marked `CALL GUEST TO CONFIRM`, with the guest's phone) and the KITCHEN ticket prints once the order is confirmed.
- Thai looks garbled: change `codePage` in `config.json` (XPrinter Thai pages are often 26, 21 or 20), restart, and use `test-print` to compare.
