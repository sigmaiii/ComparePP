//! Tauri IPC commands for folder comparison and synchronization.

use std::path::Path;
use tauri::State;

use crate::state::AppState;
use comparepp_folder::{
    compare_folders, execute_sync, plan_sync, FolderCompareOptions, FolderCompareResult, SyncExecutionReport,
    SyncPlan, SyncPreset,
};

/// Compares two directory trees using `comparepp-folder`.
#[tauri::command]
pub fn compare_folders_cmd(
    left_root: String,
    right_root: String,
    options: Option<FolderCompareOptions>,
    state: State<'_, AppState>,
) -> Result<FolderCompareResult, String> {
    state.reset_folder_cancel();
    state.record_ipc_call();
    state.push_recent_session(format!("Folder: {} <-> {}", left_root, right_root));

    let cancel_token = state.folder_cancel_token();
    let opts = options.unwrap_or_default();

    compare_folders(
        Path::new(&left_root),
        Path::new(&right_root),
        &opts,
        &cancel_token,
        |_progress| {},
    )
    .map_err(|err| err.to_string())
}

/// Signals cancellation for an active folder comparison scan.
#[tauri::command]
pub fn cancel_folder_scan(state: State<'_, AppState>) {
    state.record_ipc_call();
    state.cancel_folder_scan();
}

/// Generates a dry-run synchronization plan from folder comparison results.
#[tauri::command]
pub fn plan_folder_sync(
    result: FolderCompareResult,
    preset: SyncPreset,
    state: State<'_, AppState>,
) -> SyncPlan {
    state.record_ipc_call();
    plan_sync(&result, preset)
}

/// Executes a synchronization plan against left and right root directories.
#[tauri::command]
pub fn execute_folder_sync(
    left_root: String,
    right_root: String,
    plan: SyncPlan,
    use_trash: bool,
    state: State<'_, AppState>,
) -> SyncExecutionReport {
    state.record_ipc_call();
    state.push_recent_session(format!("Folder Sync ({:?}): {} <-> {}", plan.preset, left_root, right_root));
    execute_sync(Path::new(&left_root), Path::new(&right_root), &plan, use_trash)
}
