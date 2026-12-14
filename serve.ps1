<#
  Tiny static server for the PSL website. No Python or Node required.

    powershell -ExecutionPolicy Bypass -File website\serve.ps1            # http://localhost:8765
    powershell -ExecutionPolicy Bypass -File website\serve.ps1 -Convert   # also enables tools/convert.html

  -Convert exposes the project folder (read-only) at /__project/ and lets the
  converter write into website/models/ via PUT /__save/models/...
#>
param(
  [int]$Port = 8765,
  [switch]$Convert
)

$ErrorActionPreference = 'Stop'
$SiteRoot    = (Resolve-Path $PSScriptRoot).Path
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$ModelsRoot  = Join-Path $SiteRoot 'models'

$types = @{
  '.html'='text/html; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.js'='text/javascript; charset=utf-8'
  '.json'='application/json'; '.bin'='application/octet-stream'; '.svg'='image/svg+xml'
  '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.webp'='image/webp'; '.ico'='image/x-icon'
  '.h5'='application/octet-stream'; '.keras'='application/octet-stream'; '.txt'='text/plain; charset=utf-8'
  '.csv'='text/csv; charset=utf-8'; '.woff2'='font/woff2'
  '.mjs'='text/javascript; charset=utf-8'; '.wasm'='application/wasm'; '.task'='application/octet-stream'
}

function Resolve-Inside([string]$root, [string]$rel) {
  $rel = [Uri]::UnescapeDataString($rel).Replace('/', '\').TrimStart('\')
  $full = [IO.Path]::GetFullPath((Join-Path $root $rel))
  if (-not $full.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { return $null }
  return $full
}

function Send-Bytes($res, [int]$code, [byte[]]$bytes, [string]$type) {
  $res.StatusCode = $code
  $res.ContentType = $type
  $res.Headers['Cache-Control'] = 'no-cache'
  $res.ContentLength64 = $bytes.Length
  if ($bytes.Length) { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
  $res.OutputStream.Close()
}
function Send-Text($res, [int]$code, [string]$text) {
  Send-Bytes $res $code ([Text.Encoding]::UTF8.GetBytes($text)) 'text/plain; charset=utf-8'
}

$listener = New-Object Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host ""
Write-Host "  PSL site  ->  http://localhost:$Port/" -ForegroundColor Yellow
if ($Convert) { Write-Host "  converter ->  http://localhost:$Port/tools/convert.html" -ForegroundColor Yellow }
Write-Host "  Ctrl+C to stop"
Write-Host ""

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request; $res = $ctx.Response
    try {
      $path = $req.Url.AbsolutePath

      if ($Convert -and $req.HttpMethod -eq 'PUT' -and $path.StartsWith('/__save/')) {
        $target = Resolve-Inside $SiteRoot $path.Substring(8)
        if (-not $target -or -not $target.StartsWith($ModelsRoot, [StringComparison]::OrdinalIgnoreCase)) {
          Send-Text $res 403 'forbidden'; continue
        }
        New-Item -ItemType Directory -Force (Split-Path $target) | Out-Null
        $fs = [IO.File]::Create($target); $req.InputStream.CopyTo($fs); $fs.Close()
        Write-Host "  saved $target"
        Send-Text $res 200 'ok'; continue
      }

      if ($req.HttpMethod -ne 'GET' -and $req.HttpMethod -ne 'HEAD') { Send-Text $res 405 'method not allowed'; continue }

      if ($path.StartsWith('/__project/')) {
        if (-not $Convert) { Send-Text $res 404 'not found'; continue }
        $file = Resolve-Inside $ProjectRoot $path.Substring(11)
      } else {
        if ($path.EndsWith('/')) { $path += 'index.html' }
        $file = Resolve-Inside $SiteRoot $path
      }

      if (-not $file -or -not (Test-Path -LiteralPath $file -PathType Leaf)) { Send-Text $res 404 'not found'; continue }
      $ext = [IO.Path]::GetExtension($file).ToLower()
      $type = $types[$ext]; if (-not $type) { $type = 'application/octet-stream' }
      Send-Bytes $res 200 ([IO.File]::ReadAllBytes($file)) $type
    } catch {
      Write-Host "  error: $($_.Exception.Message)" -ForegroundColor Red
      try { Send-Text $res 500 'server error' } catch {}
    }
  }
} finally {
  $listener.Stop()
}
