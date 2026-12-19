//! Crash reporting for non-technical operators.
//!
//! The app runs with `windows_subsystem = "windows"` (no console) on offline
//! machines nobody can debug live. Every unrecoverable failure must therefore
//! end in (1) a plain-language native dialog the operator can photograph and
//! (2) a line in `error.log` a technician can read later. No silent exits.

use std::path::PathBuf;

pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

/// Rotate rather than grow forever: the log lives on a clinic PC for years.
const MAX_LOG_BYTES: u64 = 1_000_000;

/// `%APPDATA%\com.clinic.cardmanagement\error.log`, next to the DB and
/// audit.log. Computed by hand (not via Tauri paths) because the panic hook
/// can fire before — or because — the Tauri app failed to build.
pub fn error_log_path() -> PathBuf {
    match std::env::var_os("APPDATA") {
        Some(roaming) => PathBuf::from(roaming)
            .join("com.clinic.cardmanagement")
            .join("error.log"),
        None => std::env::temp_dir().join("clinic-error.log"),
    }
}

/// Append one timestamped line. Everything is best-effort: an error reporter
/// that can itself fail (and especially panic) would be worse than none.
pub fn log_error(source: &str, detail: &str) {
    let path = error_log_path();
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(meta) = std::fs::metadata(&path) {
        if meta.len() > MAX_LOG_BYTES {
            let _ = std::fs::rename(&path, path.with_extension("log.old"));
        }
    }
    // One line per entry so a photo of the file (or a grep) stays readable.
    let line = format!(
        "[{}] app v{} | {} | {}\n",
        chrono::Local::now().format("%Y-%m-%d %H:%M:%S"),
        APP_VERSION,
        source,
        detail.replace(['\n', '\r'], " ¶ "),
    );
    use std::io::Write;
    if let Ok(mut f) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
    {
        let _ = f.write_all(line.as_bytes());
    }
}

/// Blocking native dialog written for someone who will photograph it, not
/// read it. Shown for panics and fatal startup errors.
pub fn fatal_error_dialog(technical: &str) {
    let text = format!(
        "Clinic Card Management (version {APP_VERSION}) ran into a problem and has to close.\n\
         \n\
         WHAT TO DO NOW:\n\
         1. Take a photo of this whole message.\n\
         2. Restart the computer and open the app again.\n\
         3. If this message comes back, send the photo to support.\n\
         \n\
         Your patient data is NOT lost. It is stored separately from the app.\n\
         \n\
         TECHNICAL DETAILS (for support):\n\
         {technical}\n\
         \n\
         A copy of this error was saved to:\n\
         {}",
        error_log_path().display()
    );
    #[cfg(windows)]
    message_box("Clinic Card Management — Error", &text);
    #[cfg(not(windows))]
    eprintln!("{text}");
}

#[cfg(windows)]
fn message_box(title: &str, text: &str) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        MessageBoxW, MB_ICONERROR, MB_OK, MB_SETFOREGROUND, MB_TOPMOST,
    };
    let wide = |s: &str| {
        s.encode_utf16()
            .chain(std::iter::once(0))
            .collect::<Vec<u16>>()
    };
    let text_w = wide(text);
    let title_w = wide(title);
    unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            text_w.as_ptr(),
            title_w.as_ptr(),
            MB_OK | MB_ICONERROR | MB_SETFOREGROUND | MB_TOPMOST,
        );
    }
}

/// Route panics (including `expect`/`unwrap` anywhere in the backend) through
/// the log + dialog instead of a silent process death. Must be installed
/// before the Tauri builder runs. Everything inside the hook is
/// non-panicking: a panic while panicking aborts with no dialog at all.
pub fn install_panic_hook() {
    std::panic::set_hook(Box::new(|info| {
        let msg = info
            .payload()
            .downcast_ref::<&str>()
            .map(|s| s.to_string())
            .or_else(|| info.payload().downcast_ref::<String>().cloned())
            .unwrap_or_else(|| "unknown panic".to_string());
        let location = info
            .location()
            .map(|l| format!("{}:{}", l.file(), l.line()))
            .unwrap_or_else(|| "unknown location".to_string());
        log_error("PANIC", &format!("{msg} (at {location})"));
        fatal_error_dialog(&format!("{msg}\nLocation: {location}"));
    }));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn log_error_writes_one_line_and_survives_newlines() {
        // Point the log at a temp dir via APPDATA so the test never touches
        // a real profile.
        let dir = std::env::temp_dir().join(format!("clinic-crash-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let original = std::env::var_os("APPDATA");
        std::env::set_var("APPDATA", &dir);

        log_error("TEST", "line one\nline two");
        let content = std::fs::read_to_string(error_log_path()).unwrap();

        match original {
            Some(v) => std::env::set_var("APPDATA", v),
            None => std::env::remove_var("APPDATA"),
        }
        let _ = std::fs::remove_dir_all(&dir);

        let lines: Vec<&str> = content.lines().collect();
        assert_eq!(lines.len(), 1, "multi-line detail must collapse to one log line");
        assert!(lines[0].contains("TEST"));
        assert!(lines[0].contains("line one ¶ line two"));
        assert!(lines[0].contains(APP_VERSION));
    }
}
