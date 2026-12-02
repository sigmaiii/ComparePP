//! ComparePP Tauri v2 library entrypoint.
//!
//! Splitting `run()` into `lib.rs` (instead of putting everything in `main.rs`)
//! is Tauri v2's standard pattern so the same initialization code can be tested
//! and reused cleanly across targets.

pub mod commands;
pub mod state;

use state::AppState;

/// Builds and launches the ComparePP desktop application.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::system::get_app_info,
            commands::system::ping_engine,
            commands::system::sniff_sample,
            commands::system::inspect_sample_bytes,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ComparePP Tauri application");
}
