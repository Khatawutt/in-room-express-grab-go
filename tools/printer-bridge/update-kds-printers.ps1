# MANA KDS 1-Click Updater (Pull latest code + update Kitchen/Pizza/Bar printer config + restart MANA Printer Bridge)
$ErrorActionPreference = "Continue"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Set-Location $RepoRoot

Write-Host "==============================================" -ForegroundColor Cyan
Write-Host "  MANA KDS - 1-Click Printer Bridge Updater" -ForegroundColor Cyan
Write-Host "==============================================" -ForegroundColor Cyan

Write-Host "`n[1/4] Pulling latest code from GitHub (origin/main)..." -ForegroundColor Yellow
git pull origin main
if ($LASTEXITCODE -ne 0) {
    # pull ไม่ผ่าน (มีไฟล์แก้ในเครื่อง/ประวัติไม่ตรง) — ดึงเฉพาะโฟลเดอร์ printer-bridge จาก origin/main ทับ (config.json ไม่ถูกแตะ)
    Write-Host "git pull failed - forcing printer-bridge files from origin/main..." -ForegroundColor Red
    git fetch origin main
    git checkout origin/main -- tools/printer-bridge
    if ($LASTEXITCODE -ne 0) { Write-Host "[FAIL] Could not update code. Check internet / git, then run again." -ForegroundColor Red }
}
$ver = Select-String -Path (Join-Path $PSScriptRoot "printer_bridge.py") -Pattern 'BRIDGE_VERSION = "([^"]+)"' | Select-Object -First 1
if ($ver) { Write-Host ("Printer bridge code version: " + $ver.Matches[0].Groups[1].Value) -ForegroundColor Green }

$cfgPath = Join-Path $PSScriptRoot "config.json"
if (-not (Test-Path $cfgPath)) {
    Write-Host "config.json not found - copying from config.example.json..." -ForegroundColor Yellow
    Copy-Item (Join-Path $PSScriptRoot "config.example.json") $cfgPath
}

Write-Host "`n[2/4] Updating Kitchen (192.168.5.233 CP255), Pizza (192.168.5.234 CP255) & Bar/Receipt (192.168.5.232 CP26)..." -ForegroundColor Yellow
$cfg = Get-Content -LiteralPath $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($null -eq $cfg.PSObject.Properties['lineWidth']) { $cfg | Add-Member -NotePropertyName lineWidth -NotePropertyValue 48 } else { $cfg.lineWidth = 48 }
if ($null -eq $cfg.PSObject.Properties['maxFailedAttempts']) { $cfg | Add-Member -NotePropertyName maxFailedAttempts -NotePropertyValue 2 } else { $cfg.maxFailedAttempts = 2 }
if ($null -eq $cfg.PSObject.Properties['maxSlipsPerMinute']) { $cfg | Add-Member -NotePropertyName maxSlipsPerMinute -NotePropertyValue 20 } else { $cfg.maxSlipsPerMinute = 20 }
if ($null -eq $cfg.PSObject.Properties['printOnlyAccepted']) { $cfg | Add-Member -NotePropertyName printOnlyAccepted -NotePropertyValue $true } else { $cfg.printOnlyAccepted = $true }
if ($null -eq $cfg.PSObject.Properties['printOnStatuses']) { $cfg | Add-Member -NotePropertyName printOnStatuses -NotePropertyValue @('preparing') } else { $cfg.printOnStatuses = @('preparing') }

$kitchenObj = [pscustomobject]@{ ip='192.168.5.233'; port=9100; codePage=255; cancelChineseMode=$true; timeoutSeconds=5 }
$pizzaObj = [pscustomobject]@{ ip='192.168.5.234'; port=9100; codePage=255; cancelChineseMode=$true; timeoutSeconds=5 }
$barObj   = [pscustomobject]@{ ip='192.168.5.232'; port=9100; codePage=26;  cancelChineseMode=$true; timeoutSeconds=5 }

if ($null -eq $cfg.printers.PSObject.Properties['KITCHEN']) { $cfg.printers | Add-Member -NotePropertyName KITCHEN -NotePropertyValue $kitchenObj } else { $cfg.printers.KITCHEN = $kitchenObj }
if ($null -eq $cfg.printers.PSObject.Properties['PIZZA']) { $cfg.printers | Add-Member -NotePropertyName PIZZA -NotePropertyValue $pizzaObj } else { $cfg.printers.PIZZA = $pizzaObj }
if ($null -eq $cfg.printers.PSObject.Properties['BAR'])   { $cfg.printers | Add-Member -NotePropertyName BAR   -NotePropertyValue $barObj }   else { $cfg.printers.BAR   = $barObj }
if ($null -eq $cfg.printers.PSObject.Properties['RECEIPT']) { $cfg.printers | Add-Member -NotePropertyName RECEIPT -NotePropertyValue $barObj } else { $cfg.printers.RECEIPT = $barObj }

# Write UTF-8 WITHOUT BOM so Python json.load() always parses cleanly
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$jsonText = ($cfg | ConvertTo-Json -Depth 6) + "`r`n"
[System.IO.File]::WriteAllText($cfgPath, $jsonText, $utf8NoBom)
Write-Host "Updated $cfgPath (UTF-8 without BOM; appsScriptUrl preserved)." -ForegroundColor Green

foreach ($p in @(@{n='KITCHEN';ip='192.168.5.233'},@{n='PIZZA';ip='192.168.5.234'},@{n='BAR/RECEIPT';ip='192.168.5.232'})) {
    $ok = Test-NetConnection -ComputerName $p.ip -Port 9100 -InformationLevel Quiet -WarningAction SilentlyContinue
    if ($ok) { Write-Host "  [OK]   $($p.n) $($p.ip):9100" -ForegroundColor Green } else { Write-Host "  [FAIL] $($p.n) $($p.ip):9100 - check power/LAN cable/IP" -ForegroundColor Red }
}

Write-Host "`n[3/4] Restarting MANA Printer Bridge..." -ForegroundColor Yellow
Get-CimInstance Win32_Process -Filter "Name='python.exe' OR Name='pythonw.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like '*printer_bridge.py*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 600

$task = Get-ScheduledTask -TaskName 'MANA Printer Bridge' -ErrorAction SilentlyContinue
if ($task) {
    Start-ScheduledTask -TaskName 'MANA Printer Bridge'
} elseif (Test-Path (Join-Path $PSScriptRoot "kds-token.dpapi")) {
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "start-hidden.ps1")
} else {
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "install-autostart.ps1")
}

Write-Host "`n[4/4] Checking Bridge Health (http://127.0.0.1:8787/health)..." -ForegroundColor Yellow
$healthy = $false
for ($i = 1; $i -le 6; $i++) {
    Start-Sleep -Seconds 1
    try {
        $health = Invoke-RestMethod http://127.0.0.1:8787/health -TimeoutSec 3
        $health | ConvertTo-Json -Depth 4
        Write-Host "`n[OK] Printer Bridge is RUNNING!" -ForegroundColor Green
        $healthy = $true
        break
    } catch {
        # keep retrying up to 6s
    }
}

if (-not $healthy) {
    Write-Host "`n[WARN] Could not reach http://127.0.0.1:8787/health" -ForegroundColor Red
    $errLog = Join-Path $PSScriptRoot "printer-bridge.err.log"
    if (Test-Path $errLog) {
        Write-Host "--- printer-bridge.err.log ---" -ForegroundColor Yellow
        Get-Content -LiteralPath $errLog -Tail 25
    }
}

if ($healthy) {
    $ans = Read-Host "`nต้องการทดสอบพิมพ์ใบตัวอย่างทุกเครื่อง (KITCHEN, PIZZA, BAR, RECEIPT) เลยไหม? (พิมพ์ y แล้วกด Enter)"
    if ($ans -match '^[yY]') {
        'KITCHEN','PIZZA','BAR','RECEIPT' | ForEach-Object {
            try {
                $res = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/test-print -ContentType 'application/json' -Body "{`"route`":`"$_`"}"
                Write-Host "  [OK] $_ -> $($res.status)" -ForegroundColor Green
            } catch {
                Write-Host "  [FAIL] $_ -> $($_.Exception.Message)" -ForegroundColor Red
            }
        }
    }
}
Write-Host "`nเสร็จเรียบร้อย! ปิดหน้าต่างนี้ได้ครับ" -ForegroundColor Cyan
