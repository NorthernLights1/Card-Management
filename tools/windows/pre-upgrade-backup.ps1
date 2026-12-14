# Pre-upgrade backup for Clinic Card Management.
# Copies all app data (encrypted DB, auth.json, audit log, local backups) and the
# license/trial registry key into a dated folder on the Desktop, then verifies the copy.
# Restore steps are written to RESTORE.txt inside that folder.
param([switch]$NoPause)  # -NoPause: don't wait for Enter (used by CI)

$ErrorActionPreference = 'Stop'
$appId   = 'com.clinic.cardmanagement'
$dataDir = Join-Path $env:APPDATA $appId
$regKey  = 'HKCU\Software\ClinicApp'
$dest    = Join-Path ([Environment]::GetFolderPath('Desktop')) ("ClinicBackup_" + (Get-Date -Format 'yyyy-MM-dd_HHmm'))

function Done($ok, $msg) {
    if ($ok) { Write-Host "`n$msg" -ForegroundColor Green } else { Write-Host "`nFAILED: $msg" -ForegroundColor Red }
    if (-not $NoPause) { Read-Host 'Press Enter to close' | Out-Null }
    exit ([int](-not $ok))
}

try {
    Write-Host 'Clinic Card Management - backup before upgrade' -ForegroundColor Cyan

    # The DB must not be in use while copying, or the copy can be inconsistent.
    if (Get-Process -Name 'clinic', 'Clinic Card Management' -ErrorAction SilentlyContinue) {
        Done $false 'The clinic app is open. Close it, then run this again.'
    }
    foreach ($f in 'clinic.db', 'auth.json') {
        if (-not (Test-Path (Join-Path $dataDir $f))) { Done $false "No clinic data found ($f missing in $dataDir)." }
    }
    if (Test-Path $dest) { Done $false "$dest already exists. Wait a minute and run again." }

    # 1. Copy the whole data folder.
    New-Item -ItemType Directory -Path $dest | Out-Null
    $copyDir = Join-Path $dest $appId
    Copy-Item -Path $dataDir -Destination $copyDir -Recurse

    # 2. Verify every file byte-for-byte.
    $files = Get-ChildItem -Path $dataDir -Recurse -File
    foreach ($f in $files) {
        $copy = Join-Path $copyDir $f.FullName.Substring($dataDir.Length)
        if (-not (Test-Path $copy) -or (Get-FileHash $f.FullName).Hash -ne (Get-FileHash $copy).Hash) {
            Done $false "Copy check failed for $($f.FullName). Backup is NOT complete."
        }
    }

    # 3. License/trial registry key (absent is fine: nothing to save).
    $regFile = Join-Path $dest 'ClinicApp-license.reg'
    & reg.exe export $regKey $regFile /y *> $null
    $regNote = if ($LASTEXITCODE -eq 0) { 'saved' } else { 'not present on this PC (nothing to save)' }

    @"
Clinic Card Management backup - $(Get-Date -Format 'yyyy-MM-dd HH:mm')
Computer: $env:COMPUTERNAME   User: $env:USERNAME
Files: $($files.Count), all verified.   License registry key: $regNote

TO RESTORE (only if the upgrade went wrong):
1. Close Clinic Card Management.
2. Copy the folder "$appId" from here into:  $env:APPDATA
   and choose "Replace the files in the destination".
3. If the app asks for a license again, double-click ClinicApp-license.reg and confirm.
4. Open the app and log in with the usual password.
"@ | Set-Content -Path (Join-Path $dest 'RESTORE.txt') -Encoding UTF8

    Write-Host "  Data files copied and verified: $($files.Count)"
    Write-Host "  License registry key: $regNote"
    Done $true "Backup complete: $dest`nKeep this folder (and a copy on USB) until the upgrade is confirmed working."
}
catch {
    Done $false $_.Exception.Message
}
