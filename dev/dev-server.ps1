<#
.SYNOPSIS
Optional local development HTTP server with Live Auto-Reload for Sanan's Typing Game.
Uses only built-in Windows PowerShell 5.1 + .NET HttpListener (zero installs).
Not required to play the game — players can always open index.html directly.
#>
param(
  [int]$Port = 8765,
  [string]$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'

$mimeTypes = @{
  '.html' = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.png'  = 'image/png'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
}

function Get-WorkspaceStamp([string]$dir) {
  $latest = [DateTime]::MinValue
  $files = Get-ChildItem -Path $dir -Recurse -File -ErrorAction SilentlyContinue |
    Where-Object { $_.Extension -in @('.html', '.css', '.js') }
  foreach ($f in $files) {
    if ($f.LastWriteTimeUtc -gt $latest) {
      $latest = $f.LastWriteTimeUtc
    }
  }
  return $latest.Ticks.ToString()
}

$liveReloadSnippet = @'
<script>
(function(){
  if (location.protocol === 'file:') return;
  var last = null;
  setInterval(function(){
    fetch('/__stamp', { cache: 'no-store' })
      .then(function(r){ return r.text(); })
      .then(function(t){
        if (last !== null && t !== last) location.reload();
        last = t;
      })
      .catch(function(){});
  }, 900);
})();
</script>
'@

$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()

Write-Host "Sanan's Typing Game Dev Server running at $prefix" -ForegroundColor Green
Write-Host "Live Auto-Reload active. Press Ctrl+C to stop." -ForegroundColor Cyan

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response

    try {
      $urlPath = [Uri]::UnescapeDataString($req.Url.AbsolutePath)
      if ($urlPath -eq '/__stamp') {
        $stampBytes = [Text.Encoding]::UTF8.GetBytes((Get-WorkspaceStamp $Root))
        $res.ContentType = 'text/plain; charset=utf-8'
        $res.Headers.Add('Cache-Control', 'no-store')
        $res.ContentLength64 = $stampBytes.Length
        $res.OutputStream.Write($stampBytes, 0, $stampBytes.Length)
        $res.OutputStream.Close()
        continue
      }

      if ($urlPath -eq '/') { $urlPath = '/index.html' }
      $relPath = $urlPath.TrimStart('/') -replace '/', '\'
      $fullPath = [IO.Path]::GetFullPath((Join-Path $Root $relPath))

      if (-not $fullPath.StartsWith($Root, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $fullPath -PathType Leaf)) {
        $res.StatusCode = 404
        $msg = [Text.Encoding]::UTF8.GetBytes('404 Not Found')
        $res.OutputStream.Write($msg, 0, $msg.Length)
        $res.OutputStream.Close()
        continue
      }

      $ext = [IO.Path]::GetExtension($fullPath).ToLowerInvariant()
      $res.ContentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { 'application/octet-stream' }
      $res.Headers.Add('Cache-Control', 'no-store')

      if ($ext -eq '.html') {
        $html = Get-Content -Raw -Path $fullPath -Encoding UTF8
        $html = $html -replace '</body>', ($liveReloadSnippet + "`n</body>")
        $bytes = [Text.Encoding]::UTF8.GetBytes($html)
      } else {
        $bytes = [IO.File]::ReadAllBytes($fullPath)
      }

      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
      $res.OutputStream.Close()
    } catch {
      try { $res.StatusCode = 500; $res.OutputStream.Close() } catch {}
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
