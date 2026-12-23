# start-all.ps1 — Launch all 4 systems on separate localhost ports
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File .\start-all.ps1
#
# Ports:
#   8080  in-room-express-grab-go (main)
#   8081  Mana-Pos
#   8082  restaurant-kds
#   8083  Chismas-cookie
#   8084  mana-booking
#
# Press Ctrl+C to stop all servers.

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

# MIME type map (mirrors serve.ps1)
$types = @{
  '.html' = 'text/html; charset=utf-8'; '.css'   = 'text/css; charset=utf-8'
  '.js'   = 'text/javascript; charset=utf-8'; '.json' = 'application/json; charset=utf-8'
  '.jpg'  = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.png'  = 'image/png'
  '.webp' = 'image/webp'; '.svg'  = 'image/svg+xml'; '.ico'  = 'image/x-icon'
  '.gs'   = 'text/plain; charset=utf-8'; '.txt'  = 'text/plain; charset=utf-8'
}

# Systems to start: @( @{Name=...; Port=...; Root=...} )
$systems = @(
  @{ Name = "in-room-express-grab-go"; Port = 8080; Root = $root }
  @{ Name = "Mana-Pos";               Port = 8081; Root = Join-Path $root "Mana-Pos" }
  @{ Name = "restaurant-kds";         Port = 8082; Root = Join-Path $root "restaurant-kds" }
  @{ Name = "Chismas-cookie";         Port = 8083; Root = Join-Path $root "Chismas-cookie\public" }
  @{ Name = "mana-booking";           Port = 8084; Root = Join-Path $root "mana-booking" }
)

$listeners = @()

function Start-OneSystem([hashtable]$sys) {
  $name  = $sys.Name
  $port  = $sys.Port
  $dir   = $sys.Root

  if (-not (Test-Path -LiteralPath $dir -PathType Container)) {
    Write-Warning "[SKIP] ${name}: folder not found ($dir)"
    return $null
  }

  $listener = New-Object System.Net.HttpListener
  $listener.Prefixes.Add("http://localhost:$port/")
  $listener.Start()

  $job = Start-Job -Name "start-all-$name" -ScriptBlock {
    param($listener, $dir, $types)
    $types = @{}
    $uTypes = $using:types; foreach ($kv in $uTypes.GetEnumerator()) { $types[$kv.Key] = $kv.Value }

    while ($listener.IsListening) {
      try {
        $ctx = $listener.GetContext()
        $res = $ctx.Response
        try {
          $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
          if ($rel -eq '') { $rel = 'index.html' }
          $path = [IO.Path]::GetFullPath((Join-Path $dir $rel))
          if (-not $path.StartsWith($dir, [StringComparison].OrdinalIgnoreCase) -or
              -not (Test-Path -LiteralPath $path -PathType Leaf)) {
            $res.StatusCode = 404
            $bytes = [Text.Encoding]::UTF8.GetBytes('Not found')
          } else {
            $ext = [IO.Path]::GetExtension($path).ToLower()
            $res.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' }
            $bytes = [IO.File]::ReadAllBytes($path)
          }
          $res.ContentLength64 = $bytes.Length
          $res.OutputStream.Write($bytes, 0, $bytes.Length)
        } catch {
          $res.StatusCode = 500
        } finally {
          $res.Close()
        }
      } catch {
        # listener stopped
        break
      }
    }
    $listener.Stop()
  } -ArgumentList $listener, $dir, $types

  Write-Host ("[OK] {0} running at http://localhost:{1}/  (serving {2})" -f $name, $port, $dir)
  return $listener
}

try {
  foreach ($sys in $systems) {
    $l = Start-OneSystem $sys
    if ($l) { $listeners += $l }
  }

  Write-Host "`nAll systems started. Press Ctrl+C to stop all servers.`n" -ForegroundColor Green

  # Keep the script alive until Ctrl+C
  while ($true) { Start-Sleep -Seconds 1 }
}
finally {
  Write-Host "`nStopping all servers..." -ForegroundColor Yellow
  foreach ($l in $listeners) {
    try { $l.Stop() } catch {}
  }
  Get-Job -Name "start-all-*" | Stop-Job -ErrorAction SilentlyContinue
  Get-Job -Name "start-all-*" | Remove-Job -ErrorAction SilentlyContinue
  Write-Host "All servers stopped." -ForegroundColor Green
}
