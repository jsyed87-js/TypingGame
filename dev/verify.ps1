<#
.SYNOPSIS
Static quality, dependency-order, and offline-integrity verifier for Sanan's Typing Game.
Runs with zero external tools using built-in Windows PowerShell 5.1.
#>
param(
  [string]$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'
$failures = New-Object System.Collections.Generic.List[string]

function Add-Failure([string]$msg) {
  $failures.Add($msg)
  Write-Host "[FAIL] $msg" -ForegroundColor Red
}

function Add-Pass([string]$msg) {
  Write-Host "[PASS] $msg" -ForegroundColor Green
}

Write-Host "=== Sanan's Typing Game Static & Offline Verifier ===" -ForegroundColor Cyan
Write-Host "Root: $Root"

# 1. Parse SCRIPT_MANIFEST from js/core/namespace.js
$nsPath = Join-Path $Root 'js\core\namespace.js'
if (-not (Test-Path $nsPath)) {
  Add-Failure "Missing js/core/namespace.js"
} else {
  $nsText = Get-Content -Raw -Path $nsPath
  $manifestMatch = [regex]::Match($nsText, 'SCRIPT_MANIFEST\s*=\s*\[([\s\S]*?)\];')
  if (-not $manifestMatch.Success) {
    Add-Failure "Could not find SCRIPT_MANIFEST array in js/core/namespace.js"
  } else {
    $manifestScripts = [regex]::Matches($manifestMatch.Groups[1].Value, "'([^']+\.js)'") | ForEach-Object { $_.Groups[1].Value }
    if ($manifestScripts.Count -eq 0) {
      Add-Failure "SCRIPT_MANIFEST is empty"
    } else {
      Add-Pass "Loaded SCRIPT_MANIFEST with $($manifestScripts.Count) scripts"
    }

    # Verify every manifest file exists and has 'use strict';
    foreach ($rel in $manifestScripts) {
      $full = Join-Path $Root ($rel -replace '/', '\')
      if (-not (Test-Path $full)) {
        Add-Failure "Manifest script missing on disk: $rel"
      } else {
        $content = Get-Content -Raw -Path $full
        if ($content -notmatch "^\s*'use strict';") {
          Add-Failure "Missing leading 'use strict'; in $rel"
        }
      }
    }

    # Verify index.html script tags match manifest in exact order
    $indexPath = Join-Path $Root 'index.html'
    if (-not (Test-Path $indexPath)) {
      Add-Failure "Missing index.html"
    } else {
      $indexHtml = Get-Content -Raw -Path $indexPath
      $indexScripts = @([regex]::Matches($indexHtml, '<script[^>]+src="([^"]+\.js)(?:\?[^"]*)?"') | ForEach-Object { $_.Groups[1].Value })
      $expectedStr = ($manifestScripts -join '|')
      $actualStr = ($indexScripts -join '|')
      if ($expectedStr -ne $actualStr) {
        Add-Failure "index.html script order mismatch.`n  Expected: $expectedStr`n  Actual:   $actualStr"
      } else {
        Add-Pass "index.html script dependency order matches SCRIPT_MANIFEST ($($indexScripts.Count) scripts)"
      }

      # Check stylesheet links exist (ignoring optional ?v= cache-bust query strings)
      $cssLinks = [regex]::Matches($indexHtml, '<link[^>]+href="([^"]+\.css)(?:\?[^"]*)?"') | ForEach-Object { $_.Groups[1].Value }
      foreach ($css in $cssLinks) {
        $cssFull = Join-Path $Root ($css -replace '/', '\')
        if (-not (Test-Path $cssFull)) {
          Add-Failure "Missing CSS file referenced in index.html: $css"
        }
      }
      if ($cssLinks.Count -gt 0) {
        Add-Pass "All $($cssLinks.Count) CSS links in index.html exist on disk"
      }
    }

    # Verify tests/test-runner.html loads all manifest scripts except js/main.js
    $runnerPath = Join-Path $Root 'tests\test-runner.html'
    if (-not (Test-Path $runnerPath)) {
      Add-Failure "Missing tests/test-runner.html"
    } else {
      $runnerHtml = Get-Content -Raw -Path $runnerPath
      $runnerScripts = @([regex]::Matches($runnerHtml, '<script[^>]+src="\.\./(js/[^"]+\.js)"') | ForEach-Object { $_.Groups[1].Value })
      $expectedRunner = @($manifestScripts | Where-Object { $_ -ne 'js/main.js' })
      if (($expectedRunner -join '|') -ne ($runnerScripts -join '|')) {
        Add-Failure "tests/test-runner.html app script order mismatch with SCRIPT_MANIFEST"
      } else {
        Add-Pass "tests/test-runner.html script dependency order matches SCRIPT_MANIFEST"
      }
    }
  }
}

# 2. Offline Zero-Dependency Audit: no external runtime assets/CDNs (only allow explicit user-clicked Google Form link)
$appFiles = @()
$appFiles += Get-ChildItem -Path $Root -Filter '*.html' -File
if (Test-Path (Join-Path $Root 'css')) { $appFiles += Get-ChildItem -Path (Join-Path $Root 'css') -Filter '*.css' -Recurse -File }
if (Test-Path (Join-Path $Root 'js')) { $appFiles += Get-ChildItem -Path (Join-Path $Root 'js') -Filter '*.js' -Recurse -File }

$approvedFormUrls = @(
  'https://docs.google.com/forms/d/e/1FAIpQLSeWCztb6AiDKsA9IqvMGz9jmaekJ2n0xwguLJYDawNghsBrGg/formResponse',
  'https://docs.google.com/forms/d/e/1FAIpQLSeWCztb6AiDKsA9IqvMGz9jmaekJ2n0xwguLJYDawNghsBrGg/viewform?usp=pp_url',
  'https://script.google.com/macros/s/AKfycbw-r3ojVtOCYemM2g63KqftDNulxG9SpIRi_8YBycYkXtCtLE6VBL2P6QaAHOlBLmPI/exec'
)
$externalHits = 0
foreach ($file in $appFiles) {
  $raw = Get-Content -Raw -Path $file.FullName
  foreach ($u in $approvedFormUrls) { $raw = $raw.Replace($u, '') }
  $matches = [regex]::Matches($raw, '(https?://|//cdn\.|fonts\.googleapis\.com|unpkg\.com|jsdelivr\.net)', 'IgnoreCase')
  if ($matches.Count -gt 0) {
    $externalHits += $matches.Count
    Add-Failure "External URL detected in $($file.FullName): $($matches[0].Value)"
  }
}
if ($externalHits -eq 0) {
  Add-Pass "Offline Audit clean: 0 external runtime dependencies across $($appFiles.Count) app files"
}

# 3. Check for unsafe innerHTML usage in js/
$jsFiles = Get-ChildItem -Path (Join-Path $Root 'js') -Filter '*.js' -Recurse -File
$innerHtmlHits = 0
foreach ($file in $jsFiles) {
  $raw = Get-Content -Raw -Path $file.FullName
  if ($raw -match '\.innerHTML\s*=') {
    $innerHtmlHits++
    Add-Failure "Direct .innerHTML assignment detected in $($file.Name) (use safe DOM builders / textContent)"
  }
}
if ($innerHtmlHits -eq 0) {
  Add-Pass "DOM Security Audit clean: 0 unsafe .innerHTML assignments across $($jsFiles.Count) JS files"
}

Write-Host ""
if ($failures.Count -gt 0) {
  Write-Host "VERIFICATION FAILED with $($failures.Count) issue(s)." -ForegroundColor Red
  exit 1
} else {
  Write-Host "ALL STATIC & OFFLINE CHECKS PASSED!" -ForegroundColor Green
  exit 0
}
