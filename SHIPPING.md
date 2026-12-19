# Shipping & Offline Installation Guide

How to build, ship (via USB), and install **Clinic Card Management** on a
Windows PC with **no internet access**.

## What the installer contains

`Clinic Card Management_<version>_x64-setup.exe` is fully self-contained:

| Dependency | How it's handled |
|---|---|
| Microsoft WebView2 runtime | Full offline installer embedded; installed silently if missing or older than v120 |
| Visual C++ runtime | Statically linked into the exe — no VC++ Redistributable needed |
| SQLCipher + OpenSSL | Compiled into the binary at build time |
| Fonts / web assets | System fonts only ("Segoe UI"); zero network references |

Nothing is downloaded at install time or at run time. The only requirement on
the client machine is **64-bit Windows 10 (1803) or newer**.

## Building the installer

**Option A — GitHub Actions (no local Windows setup needed).** On GitHub:
Actions → **Windows build** → **Run workflow** (or push a `v*` tag).
When the run finishes (~30–45 min cold, faster cached), download the
**clinic-windows-installer** artifact from the run page and unzip it onto the USB
drive. The workflow also runs the Rust and frontend test suites before
building, and fails instead of producing a broken installer.

**Option B — a Windows machine with internet:**

```powershell
powershell -ExecutionPolicy Bypass -File .\build-installer.ps1
```

The script checks prerequisites (Node, Rust/MSVC, Strawberry Perl, NASM, VS C++
Build Tools), builds, and stages everything in `dist-ship\`. Copy that whole
folder onto the USB drive.

Both paths run the same `build-installer.ps1`, so they produce the same ship
folder — including the >100 MB size check that proves the WebView2 offline
runtime really got embedded.

USB contents after staging:

- `Clinic Card Management_<version>_x64-setup.exe` — the installer (this is all the client normally needs)
- `MicrosoftEdgeWebView2RuntimeInstallerX64.exe` — manual WebView2 fallback (only if step 3 below is needed)
- `SHA256SUMS.txt` — checksums to verify the copy is intact
- `pre-upgrade-backup.cmd` / `.ps1` — double-click before upgrading to copy patient data and license to the Desktop
- `SHIPPING.md` — this guide

## Installing on the client machine

1. Plug in the USB, copy the setup exe to the Desktop (don't run it from the USB —
   some AVs treat USB-launched executables more aggressively).
2. **Right-click → Run as administrator.** Not strictly required for the app
   itself, but the embedded WebView2 runtime install needs elevation on a
   machine that's never had it.
3. If the app later opens as a blank window (very unlikely), run
   `MicrosoftEdgeWebView2RuntimeInstallerX64.exe` from the USB manually, then
   start the app again.

### If SmartScreen blocks it ("Windows protected your PC")

The installer is not code-signed, so this warning is expected on a machine that
has never seen it. Click **More info → Run anyway**. This is a one-time step.

### If antivirus quarantines it

1. Verify the file first: in PowerShell,
   `Get-FileHash '.\Clinic Card Management_<version>_x64-setup.exe' -Algorithm SHA256`
   must match `SHA256SUMS.txt`. If it doesn't match, re-copy from the USB — do not proceed.
2. Restore the file from the AV quarantine and add an exclusion for the install
   folder: `C:\Users\<user>\AppData\Local\Clinic Card Management`.
3. Windows Defender path: Windows Security → Virus & threat protection →
   Manage settings → Exclusions.

Permanent fix if this keeps being a problem across clients: buy a code-signing
certificate (OV builds reputation over time; EV clears SmartScreen immediately)
and set `bundle.windows.certificateThumbprint` / `signCommand` in
`tauri.conf.json`.

## Upgrading over a previous installation

The installer handles a stale install from an earlier package automatically:

- Detects and removes the previously installed version (same app identifier).
- Force-closes the old app if it's still running.
- Clears the old WebView2 profile cache (`%LOCALAPPDATA%\com.clinic.cardmanagement\EBWebView`)
  — a stale cache is the usual cause of a permanently blank window.
- Upgrades a broken or ancient WebView2 runtime from the embedded copy
  (`minimumWebview2Version` in `tauri.conf.json`).

**What is preserved — the installer never touches these:**

- Patient database, users/passwords, backups, audit log:
  `%APPDATA%\com.clinic.cardmanagement\`
- License / trial state: registry `HKCU\Software\ClinicApp` (trial does not
  restart on reinstall — this is by design).

If the old installation is too broken for the auto-upgrade (uninstaller
deleted, half-copied files): uninstall it via **Settings → Apps** first (or just
delete `%LOCALAPPDATA%\Clinic Card Management`), then run the new installer.
Patient data and license state survive that too.

### True factory reset (destroys patient data — last resort only)

1. Uninstall the app.
2. Delete `%APPDATA%\com.clinic.cardmanagement\` — **this erases the patient database**.
3. Delete registry key `HKCU\Software\ClinicApp` — this resets the trial/license.

## When something fails — photo diagnosis guide

The operator is not technical but can take pictures. Every failure now has a
**visible, photographable surface** — there are exactly four, and each photo
tells you which layer failed:

| What the photo shows | What failed | Where the detail is |
|---|---|---|
| An installer dialog with an error | The install itself (disk, permissions, WebView2 step) | The dialog text |
| A Windows message box titled **"Clinic Card Management — Error"** | The Rust backend crashed or could not start | Dialog shows version + technical detail; same text in `error.log` |
| A full **dark-red screen** saying "The app ran into a problem and stopped" | The UI crashed while rendering | Screen shows version + error + component stack; same in `error.log` |
| A **red banner** across the top of the app | A background operation failed unexpectedly (app still usable) | Banner text; same in `error.log` |

Every surface tells the operator to photograph the whole screen, states that
patient data is safe, and includes the app version — so one photo is enough to
identify the build and the failing layer with no guesswork.

"I double-clicked and nothing happened" should no longer be possible: backend
panics and startup failures that used to die silently (the exe has no console)
now always raise the message box above.

### The error log

Everything shown on those surfaces is also appended to:

```
%APPDATA%\com.clinic.cardmanagement\error.log
```

One timestamped line per error, each stamped with the app version. Rotates at
~1 MB to `error.log.old`. To have someone send it to you: press **Windows key + R**,
type `%APPDATA%\com.clinic.cardmanagement`, press Enter, copy `error.log` onto
a USB stick (or photograph the last lines opened in Notepad). The log contains
no patient data — errors log identifiers and messages only.

## Post-install smoke test (2 minutes, on the client machine)

1. App starts and shows the login / license screen — no blank window.
2. Log in, register a test patient, confirm it appears in search.
3. Delete the test patient (Admin → Deleted screen shows it).
4. Settings → Device ID displays a value (license hardware lock works).
