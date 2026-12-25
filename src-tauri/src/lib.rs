mod commands;
mod ipc;
mod model;
mod runner;
mod state;
mod store;

use state::AppState;
use store::Store;
use tauri::{Manager, RunEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let config_dir = app.path().app_config_dir()?;
            let store = Store::new(config_dir.join("state.json"));
            let app_state = AppState::new(store)
                .map_err(|e| Box::new(e) as Box<dyn std::error::Error>)?;
            app.manage(app_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_cmds,
            commands::save_cmd,
            commands::delete_cmd,
            commands::reorder_cmds,
            commands::list_folders,
            commands::set_folders,
            commands::rename_folder,
            commands::delete_folder,
            commands::get_settings,
            commands::save_settings,
            commands::run_cmd,
            commands::stop_cmd,
            commands::clear_output,
            commands::get_run_state,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if let RunEvent::ExitRequested { .. } = event {
            let state = app_handle.state::<AppState>();
            let killers: Vec<_> = state
                .running
                .lock()
                .unwrap()
                .killers
                .drain()
                .map(|(_, k)| k)
                .collect();
            for kill in killers {
                kill();
            }
        }
    });
}
