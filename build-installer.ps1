<#
.SYNOPSIS
  Builds the fully-offline Windows installer for Clinic Card Management and
  stages a ship-ready folder (dist-ship\) to copy onto a USB drive.

.DESCRIPTION
  Run this ON A WINDOWS MACHINE that has internet access. The CLIENT machine
  needs none: the produced installer embeds the WebView2 runtime (offline
  installer), the app statically links the MSVC C runtime, and SQLCipher +
  OpenSSL are compiled into the binary. No download happens at install time.

  One-time build prerequisites on THIS machine:
    - Node.js 18+                https://nodejs.org
    - Rust (MSVC host)           https://rustup.rs
    - VS Build Tools ("Desktop development with C++" workload)
                                 https://visualstudio.microsoft.com/visual-cpp-build-tools/
    - Strawberry Perl            https://strawberryperl.com   (vendored OpenSSL)
    - NASM (on PATH)             https://nasm.us              (vendored OpenSSL)

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\build-installer.ps1
#>

$ErrorActionPreference = "Stop"

$root   = Split-Path -Parent $MyInvocation.MyCommand.Path
$clinic = Join-Path $root "clinic"
$ship   = Join-Path $root "dist-ship"

# ---------------------------------------------------------------- prereqs ----
Write-Host "`n== Checking build prerequisites ==" -ForegroundColor Cyan
$missing = @()
function Require-Tool([string]$name, [string]$hint) {
    $cmd = Get-Command $name -ErrorAction SilentlyContinue
    if ($cmd) {
        Write-Host ("  ok  {0,-6} {1}" -f $name, $cmd.Source)
    } else {
        Write-Host ("  MISSING: {0}  ->  {1}" -f $name, $hint) -ForegroundColor Red
        $script:missing += $name
    }
}
Require-Tool node  "install Node.js LTS from https://nodejs.org"
Require-Tool npm   "comes with Node.js"
Require-Tool rustc "install Rust (MSVC) from https://rustup.rs"
Require-Tool cargo "install Rust (MSVC) from https://rustup.rs"
Require-Tool perl  "install Strawberry Perl from https://strawberryperl.com (needed to build SQLCipher's vendored OpenSSL)"
Require-Tool nasm  "install NASM from https://nasm.us and add it to PATH (needed to build vendored OpenSSL)"
if ($missing.Count -gt 0) {
    throw "Install the missing tools above, reopen the terminal, and re-run this script."
}

# VS C++ build tools: rustc needs link.exe; give a clear message instead of a
# cryptic linker failure 20 minutes into the build.
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
if (Test-Path $vswhere) {
    $vc = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    if (-not $vc) {
        Write-Host "  WARNING: Visual Studio found, but the 'Desktop development with C++' workload appears to be missing." -ForegroundColor Yellow
    } else {
        Write-Host "  ok  MSVC   $vc"
    }
} else {
    Write-Host "  WARNING: could not verify VS Build Tools (vswhere.exe not found). If the build fails at 'link.exe', install the 'Desktop development with C++' workload." -ForegroundColor Yellow
}

# ------------------------------------------------------------------ build ----
Write-Host "`n== Building (this takes a while on first run) ==" -ForegroundColor Cyan
Push-Location $clinic
try {
    npm ci
    if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }
    npm run tauri build
    if ($LASTEXITCODE -ne 0) { throw "tauri build failed" }
} finally {
    Pop-Location
}

# ------------------------------------------------------------------ stage ----
Write-Host "`n== Staging ship folder ==" -ForegroundColor Cyan
$bundleDir = Join-Path $clinic "src-tauri\target\release\bundle\nsis"
$installer = Get-ChildItem $bundleDir -Filter *.exe |
    Sort-Object LastWriteTime | Select-Object -Last 1
if (-not $installer) { throw "No installer found in $bundleDir" }

# The embedded WebView2 offline installer alone is ~150 MB. A small exe means
# tauri failed to embed it and the client machine would need internet — abort.
$sizeMB = [math]::Round($installer.Length / 1MB)
if ($installer.Length -lt 100MB) {
    throw "Installer is only $sizeMB MB - the offline WebView2 runtime was NOT embedded (check 'webviewInstallMode' in tauri.conf.json and build-machine internet). Do not ship this file."
}
Write-Host "  installer: $($installer.Name) ($sizeMB MB, WebView2 embedded)"

New-Item -ItemType Directory -Force -Path $ship | Out-Null
Copy-Item $installer.FullName $ship -Force

# Standalone WebView2 installer as a manual fallback in case an aggressive AV
# blocks the embedded install step. Same permalink Microsoft documents for the
# Evergreen Standalone (offline) x64 installer.
$wv2 = Join-Path $ship "MicrosoftEdgeWebView2RuntimeInstallerX64.exe"
Write-Host "  downloading standalone WebView2 fallback installer..."
try {
    Invoke-WebRequest -Uri "https://go.microsoft.com/fwlink/?linkid=2124701" -OutFile $wv2
} catch {
    Write-Host "  WARNING: could not download the standalone WebView2 fallback ($_). The main installer still embeds WebView2; the fallback is optional." -ForegroundColor Yellow
}

# Checksums so the client (or you, over the phone) can verify the USB copy
# survived intact and calm any antivirus dispute.
$sums = Join-Path $ship "SHA256SUMS.txt"
Get-ChildItem $ship -Filter *.exe | ForEach-Object {
    "{0}  {1}" -f (Get-FileHash $_.FullName -Algorithm SHA256).Hash, $_.Name
} | Set-Content $sums

Copy-Item (Join-Path $root "SHIPPING.md") $ship -Force
Copy-Item (Join-Path $root "tools\windows\pre-upgrade-backup.*") $ship -Force

Write-Host "`n== Done ==" -ForegroundColor Green
Write-Host "Copy the entire folder to the USB drive:`n  $ship"
Get-ChildItem $ship | ForEach-Object { Write-Host ("  - " + $_.Name) }
