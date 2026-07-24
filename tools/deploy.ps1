<#
.SYNOPSIS
    Medhara TV — Full Deployment Pipeline
.DESCRIPTION
    Builds, packages, installs, and launches the app on Samsung TV.
    Usage: .\tools\deploy.ps1 [-skipBuild] [-skipLaunch] [-wgt <path>]
#>

param(
    [switch]$skipBuild,
    [switch]$skipLaunch,
    [string]$wgt = ""
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot

# Read config
$configPath = Join-Path $PSScriptRoot "tv-config.json"
$config = Get-Content $configPath -Raw | ConvertFrom-Json
$tvIP   = $config.tv.ip
$tvPort = $config.tv.port
$sdb    = $config.tv.sdb_path
$tz     = $config.tv.tz_path
$appId  = "MedharaTV1.MedharaTV"

if (-not (Test-Path $sdb)) { Write-Error "sdb not found: $sdb"; exit 1 }
if (-not (Test-Path $tz))  { Write-Error "tz not found: $tz";  exit 1 }

Write-Host "=== Medhara TV - Deploy ===" -ForegroundColor Cyan
Write-Host "TV: $tvIP`:$tvPort   App: $appId" -ForegroundColor Cyan

# Step 1: Build
if (-not $skipBuild) {
    Write-Host "[1/4] Building..." -ForegroundColor Yellow
    Push-Location $ProjectRoot
    npm run build:prod *>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Error "Build failed" }
    Pop-Location
    Write-Host "  OK" -ForegroundColor Green
} else {
    Write-Host "[1/4] Skip build" -ForegroundColor DarkYellow
}

# Step 2: Package + Sign
Write-Host "[2/4] Packaging..." -ForegroundColor Yellow

$debugDir = Join-Path $ProjectRoot "Debug"
$distDir  = Join-Path $ProjectRoot "dist"

if ($wgt -and (Test-Path $wgt)) {
    $installWgt = $wgt
} elseif (Test-Path (Join-Path $debugDir "medhara-tv.wgt")) {
    $installWgt = Join-Path $debugDir "medhara-tv.wgt"
} elseif (Test-Path (Join-Path $distDir "medhara.wgt")) {
    $installWgt = Join-Path $distDir "medhara.wgt"
} else {
    Write-Host "  .. Running tz pack (may take a few minutes)..." -ForegroundColor Yellow
    $out = & $tz pack -t wgt -o $distDir $ProjectRoot 2>&1
    if ($LASTEXITCODE -ne 0) { Write-Error "Pack failed: $out" }
    if ($out -match "Package File Location: (.+\.wgt)") {
        $installWgt = $matches[1]
    } else {
        $installWgt = Join-Path $debugDir "medhara-tv.wgt"
        if (-not (Test-Path $installWgt)) { Write-Error "No wgt found" }
    }
}
Write-Host "  OK  $installWgt" -ForegroundColor Green

# Step 3: Connect SDB + Install
Write-Host "[3/4] Installing..." -ForegroundColor Yellow

for ($i = 0; $i -lt 3; $i++) {
    $r = & $sdb connect "${tvIP}:${tvPort}" 2>&1
    if ($r -match "connected") { break }
    Start-Sleep -Seconds 2
}

$r = & $sdb install $installWgt 2>&1
if ($LASTEXITCODE -ne 0 -or $r -match "error") {
    Write-Host "  .. Install failed, uninstalling first..." -ForegroundColor Yellow
    & $sdb uninstall $appId 2>&1 | Out-Null
    Start-Sleep -Seconds 1
    $r = & $sdb install $installWgt 2>&1
    if ($LASTEXITCODE -ne 0) { Write-Error "Install failed" }
}
Write-Host "  OK  Installed" -ForegroundColor Green

# Step 4: Launch
if (-not $skipLaunch) {
    Write-Host "[4/4] Launching..." -ForegroundColor Yellow
    & $sdb shell 0 app_launcher -p $appId 2>&1 | Out-Null
    Write-Host "  OK  Launch sent. Check your TV screen!" -ForegroundColor Green
}

Write-Host "=== Done ===" -ForegroundColor Cyan
