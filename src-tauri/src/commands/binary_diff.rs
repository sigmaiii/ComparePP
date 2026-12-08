//! Tauri IPC commands for binary file comparison and patching.

use std::path::Path;
use tauri::State;

use crate::state::AppState;
use comparepp_binary::{
    copy_byte_range, read_binary_page, scan_binary_diff_map, BinaryDiffSummary, BinaryPage,
    BinaryPageRequest, ByteRange,
};

/// Scans two binary files and returns a summary map of all differing byte ranges.
#[tauri::command]
pub fn scan_binary_diff_cmd(
    left_path: String,
    right_path: String,
    state: State<'_, AppState>,
) -> Result<BinaryDiffSummary, String> {
    state.reset_binary_cancel();
    state.record_ipc_call();
    state.push_recent_session(format!("Binary: {} <-> {}", left_path, right_path));

    let cancel_token = state.binary_cancel_token();

    scan_binary_diff_map(Path::new(&left_path), Path::new(&right_path), &cancel_token)
        .map_err(|err| err.to_string())
}

/// Signals cancellation for an active binary scan.
#[tauri::command]
pub fn cancel_binary_scan(state: State<'_, AppState>) {
    state.record_ipc_call();
    state.cancel_binary_scan();
}

/// Reads a window of bytes (`BinaryPage`) from both binary files at the specified offset and length.
#[tauri::command]
pub fn read_binary_page_cmd(
    left_path: String,
    right_path: String,
    offset: u64,
    length: usize,
    state: State<'_, AppState>,
) -> Result<BinaryPage, String> {
    state.record_ipc_call();
    let req = BinaryPageRequest { offset, length };
    read_binary_page(Path::new(&left_path), Path::new(&right_path), req)
        .map_err(|err| err.to_string())
}

/// Copies a byte range from source file to destination file.
#[tauri::command]
pub fn copy_binary_range_cmd(
    src_path: String,
    dst_path: String,
    range: ByteRange,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.record_ipc_call();
    copy_byte_range(Path::new(&src_path), Path::new(&dst_path), range)
        .map_err(|err| err.to_string())
}
