# Print (or reprint) one order at the bar printer.
#   .\tools\printer-bridge\print-order.ps1 MN261204-1230-ABC
#   .\tools\printer-bridge\print-order.ps1 MN261204-1230-ABC -Route KITCHEN
#   .\tools\printer-bridge\print-order.ps1 MN261204-1230-ABC -Route BOTH
param(
  [Parameter(Mandatory = $true, Position = 0)][string]$OrderId,
  [ValidateSet('RECEIPT', 'KITCHEN', 'BOTH')][string]$Route = 'RECEIPT'
)
$body = @{ orderId = $OrderId; route = $Route } | ConvertTo-Json -Compress
try {
  $result = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:8787/print' -ContentType 'application/json' -Body $body
  Write-Host ("Printed {0} (room {1}) -> {2}" -f $result.orderId, $result.room, ($result.routes -join ', ')) -ForegroundColor Green
}
catch {
  $detail = $_.ErrorDetails.Message
  if (-not $detail) { $detail = $_.Exception.Message }
  Write-Host "Print failed: $detail" -ForegroundColor Red
  Write-Host 'Check: Invoke-RestMethod http://127.0.0.1:8787/health'
  exit 1
}
