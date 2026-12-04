$ErrorActionPreference = 'Stop'
$bridgeDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$tokenPath = Join-Path $bridgeDir 'kds-token.dpapi'
$startScript = Join-Path $bridgeDir 'start-hidden.ps1'
$taskName = 'MANA Printer Bridge'

if (-not (Test-Path (Join-Path $bridgeDir 'config.json'))) {
  throw 'Missing config.json. Configure the printer bridge before installing autostart.'
}

$secureToken = Read-Host 'Enter the Apps Script KDS_ACTION_TOKEN (input is hidden)' -AsSecureString
if ($secureToken.Length -eq 0) {
  throw 'KDS_ACTION_TOKEN cannot be empty'
}
ConvertFrom-SecureString $secureToken |
  Set-Content -LiteralPath $tokenPath -Encoding ASCII

$userId = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$powershellPath = (Get-Command powershell.exe -ErrorAction Stop).Source
$arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $startScript
$action = New-ScheduledTaskAction -Execute $powershellPath -Argument $arguments -WorkingDirectory $bridgeDir
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $userId
$principal = New-ScheduledTaskPrincipal -UserId $userId -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -Hidden

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger `
  -Settings $settings -Principal $principal -Description 'Starts the MANA LAN printer bridge hidden at user sign-in.' `
  -Force | Out-Null

$running = @(Get-CimInstance Win32_Process -Filter "Name='python.exe' OR Name='pythonw.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine.Contains('printer_bridge.py') })
if ($running.Count -gt 1) {
  throw 'More than one printer bridge process is running. Stop duplicate bridge processes before continuing.'
}
if ($running.Count -eq 1) {
  Stop-Process -Id $running[0].ProcessId
}

Start-ScheduledTask -TaskName $taskName
Start-Sleep -Seconds 2
$task = Get-ScheduledTask -TaskName $taskName
Write-Host ('Scheduled task {0} is {1}. It will also start at the next sign-in.' -f $taskName, $task.State)
Write-Host 'Health check: http://127.0.0.1:8787/health'
