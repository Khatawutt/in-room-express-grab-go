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
