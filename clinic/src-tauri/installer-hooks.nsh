; NSIS hooks compiled into the Tauri installer
; (wired up via tauri.conf.json > bundle > windows > nsis > installerHooks).
;
; Target machines are offline clinic PCs that may hold a stale install from an
; earlier package. These hooks only remove app binaries and browser caches.
; Patient data (%APPDATA%\com.clinic.cardmanagement\ — DB, auth.json, audit.log,
; backups) and the trial/license key (HKCU\Software\ClinicApp) are intentionally
; never touched, so an upgrade preserves everything.

!macro NSIS_HOOK_PREINSTALL
  ; A stale install may still be running; kill it so files can be replaced.
  ; Both names covered in case an older package used the crate binary name.
  nsExec::Exec 'taskkill /F /T /IM "Clinic Card Management.exe"'
  Pop $0
  nsExec::Exec 'taskkill /F /T /IM "clinic.exe"'
  Pop $0

  ; Drop the WebView2 profile cache left behind by a previous install. A corrupt
  ; or version-mismatched cache is the usual cause of a permanently blank window.
  ; This is only the embedded browser's cache — no patient data lives here.
  RMDir /r "$LOCALAPPDATA\com.clinic.cardmanagement\EBWebView"
!macroend
