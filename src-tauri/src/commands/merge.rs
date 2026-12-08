//! Tauri IPC commands for 3-way text merging and conflict resolution.

use std::path::Path;
use tauri::State;

use crate::state::AppState;
use comparepp_diff::{apply_conflict_choice, merge_files, merge_three_way, ConflictChoice, MergeResult};

/// Performs a 3-way merge of three text files on disk.
#[tauri::command]
pub fn merge_text_files_cmd(
    base_path: String,
    left_path: String,
    right_path: String,
    state: State<'_, AppState>,
) -> Result<MergeResult, String> {
    state.record_ipc_call();
    state.push_recent_session(format!("Merge: base={}, left={}, right={}", base_path, left_path, right_path));
    merge_files(Path::new(&base_path), Path::new(&left_path), Path::new(&right_path))
        .map_err(|err| err.to_string())
}

/// Performs a 3-way merge of three text strings in memory.
#[tauri::command]
pub fn merge_text_strings_cmd(
    base_text: String,
    left_text: String,
    right_text: String,
    state: State<'_, AppState>,
) -> MergeResult {
    state.record_ipc_call();
    merge_three_way(&base_text, &left_text, &right_text)
}

/// Resolves an interactive conflict region with a user choice.
#[tauri::command]
pub fn resolve_merge_conflict_cmd(
    result: MergeResult,
    region_id: usize,
    choice: ConflictChoice,
    state: State<'_, AppState>,
) -> MergeResult {
    state.record_ipc_call();
    apply_conflict_choice(&result, region_id, choice)
}
