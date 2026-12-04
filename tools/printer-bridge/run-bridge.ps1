$ErrorActionPreference = 'Stop'
$bridgeDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$configPath = Join-Path $bridgeDir 'config.json'
$pythonPath = (Get-Command py -ErrorAction Stop).Source

if (-not (Test-Path $configPath)) {
  throw "Missing $configPath"
}

$secureToken = Read-Host 'Enter the Apps Script KDS_ACTION_TOKEN (input is hidden)' -AsSecureString
$tokenPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
try {
  $env:MANA_KDS_ACTION_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenPtr)
  & $pythonPath (Join-Path $bridgeDir 'printer_bridge.py') $configPath
  if ($LASTEXITCODE -ne 0) {
    throw "Printer bridge exited with code $LASTEXITCODE"
  }
}
finally {
  Remove-Item Env:\MANA_KDS_ACTION_TOKEN -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenPtr)
}
