mod audit;
mod auth;
mod backup;
mod commands;
mod crash;
mod db;
mod import;
mod license;
mod patient;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // The exe runs without a console on machines nobody can debug live: every
    // unrecoverable failure must end in a photographable dialog + error.log
    // entry, never a silent exit.
    crash::install_panic_hook();

    let result = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir().map_err(|e| {
                format!("Could not locate the Windows AppData folder for this user account: {e}")
            })?;
            app.manage(commands::AppState::new(data_dir));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::is_initialized,
            commands::initialize_admin,
            commands::login,
            commands::logout,
            commands::current_user,
            commands::add_user,
            commands::remove_user,
            commands::list_users,
            commands::reset_user_password,
            commands::change_password,
            commands::list_patients,
            commands::list_patients_page,
            commands::register_patient,
            commands::update_patient,
            commands::delete_patient,
            commands::search_patients,
            commands::get_patient,
            commands::check_duplicates,
            commands::list_deleted_patients,
            commands::restore_patient,
            commands::purge_patient,
            commands::usb_status,
            commands::list_removable_drives,
            commands::set_usb_backup,
            commands::export_backup,
            commands::restore_preview,
            commands::restore_apply,
            commands::read_audit_log,
            commands::import_preview,
            commands::import_apply,
            commands::export_patient_csv,
            commands::get_patient_stats,
            commands::get_device_id,
            commands::get_license_status,
            commands::activate_license,
            commands::log_frontend_error,
        ])
        .run(tauri::generate_context!());

    if let Err(e) = result {
        let msg = format!("The app could not start: {e}");
        crash::log_error("STARTUP", &msg);
        crash::fatal_error_dialog(&msg);
        std::process::exit(1);
    }
}
