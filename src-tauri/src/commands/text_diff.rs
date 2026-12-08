//! Tauri IPC commands for 2-way text diffing, hunk copying, and file saving.

use std::path::Path;
use tauri::State;

use crate::state::AppState;
use comparepp_core::LineEnding;
use comparepp_diff::{CopyDirection, TextDiffOptions, TextDiffResult};

/// Compares two text files on disk using `comparepp-diff`.
#[tauri::command]
pub fn diff_text_files_cmd(
    left_path: String,
    right_path: String,
    options: Option<TextDiffOptions>,
    state: State<'_, AppState>,
) -> Result<TextDiffResult, String> {
    state.record_ipc_call();
    state.push_recent_session(format!("Text: {} <-> {}", left_path, right_path));
    let opts = options.unwrap_or_default();
    comparepp_diff::diff_files(Path::new(&left_path), Path::new(&right_path), &opts)
        .map_err(|err| err.to_string())
}

/// Compares two text strings directly in memory using `comparepp-diff`.
#[tauri::command]
pub fn diff_text_strings_cmd(
    left_text: String,
    right_text: String,
    options: Option<TextDiffOptions>,
    state: State<'_, AppState>,
) -> TextDiffResult {
    state.record_ipc_call();
    let opts = options.unwrap_or_default();
    comparepp_diff::diff_text(&left_text, &right_text, &opts)
}

/// Copies a specific diff hunk from source to target side.
#[tauri::command]
pub fn copy_text_hunk_cmd(
    left_text: String,
    right_text: String,
    hunk_id: usize,
    direction: CopyDirection,
    options: Option<TextDiffOptions>,
    state: State<'_, AppState>,
) -> (String, String) {
    state.record_ipc_call();
    let opts = options.unwrap_or_default();
    comparepp_diff::copy_hunk(&left_text, &right_text, hunk_id, direction, &opts)
}

/// Saves text content to disk with specified line endings.
#[tauri::command]
pub fn save_text_file_cmd(
    path: String,
    content: String,
    line_ending: LineEnding,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.record_ipc_call();
    comparepp_diff::save_text_file(Path::new(&path), &content, line_ending)
        .map_err(|err| err.to_string())
}
