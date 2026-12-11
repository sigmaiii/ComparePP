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
            commands::system::pick_path_cmd,
            commands::system::pick_save_path_cmd,
            commands::folder::compare_folders_cmd,
            commands::folder::cancel_folder_scan,
            commands::folder::plan_folder_sync,
            commands::folder::execute_folder_sync,
            commands::text_diff::diff_text_files_cmd,
            commands::text_diff::diff_text_strings_cmd,
            commands::text_diff::copy_text_hunk_cmd,
            commands::text_diff::save_text_file_cmd,
            commands::binary_diff::scan_binary_diff_cmd,
            commands::binary_diff::cancel_binary_scan,
            commands::binary_diff::read_binary_page_cmd,
            commands::binary_diff::copy_binary_range_cmd,
            commands::merge::merge_text_files_cmd,
            commands::merge::merge_text_strings_cmd,
            commands::merge::resolve_merge_conflict_cmd,
            commands::config::load_preferences_cmd,
            commands::config::save_preferences_cmd,
            commands::config::resync_binary_sample_cmd,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ComparePP Tauri application");
}
