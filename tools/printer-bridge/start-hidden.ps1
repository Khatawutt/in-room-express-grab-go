$ErrorActionPreference = 'Stop'
$bridgeDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$tokenPath = Join-Path $bridgeDir 'kds-token.dpapi'
$configPath = Join-Path $bridgeDir 'config.json'
$bridgePath = Join-Path $bridgeDir 'printer_bridge.py'

if (-not (Test-Path $tokenPath)) {
  throw "Missing encrypted token file: $tokenPath"
}
if (-not (Test-Path $configPath)) {
  throw "Missing bridge config: $configPath"
}

$pythonPath = (Get-Command py.exe -ErrorAction Stop).Source
$processes = @(Get-CimInstance Win32_Process -Filter "Name='python.exe' OR Name='pythonw.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine.Contains('printer_bridge.py') })
if ($processes.Count -gt 0) {
  exit 0
}

$encryptedToken = (Get-Content -LiteralPath $tokenPath -Raw).Trim()
$secureToken = ConvertTo-SecureString $encryptedToken
$tokenPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
try {
  $env:MANA_KDS_ACTION_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenPtr)
  $stdout = Join-Path $bridgeDir 'printer-bridge.out.log'
  $stderr = Join-Path $bridgeDir 'printer-bridge.err.log'
  $arguments = '-3 "{0}" "{1}"' -f $bridgePath, $configPath
  Start-Process -FilePath $pythonPath -ArgumentList $arguments -WindowStyle Hidden `
    -RedirectStandardOutput $stdout -RedirectStandardError $stderr | Out-Null
}
finally {
  Remove-Item Env:\MANA_KDS_ACTION_TOKEN -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenPtr)
}
