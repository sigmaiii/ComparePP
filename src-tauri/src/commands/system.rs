//! Milestone 0 diagnostic and verification IPC commands.
//!
//! These commands validate the React <-> Rust serialization bridge (`serde`),
//! managed state (`tauri::State`), and core engine crate integration.

use comparepp_binary::{inspect_bytes, ByteInspection, Endianness};
use comparepp_core::{app_info, detect_content_kind, detect_line_ending, AppInfo, ContentKind, LineEnding};
use serde::Serialize;
use tauri::State;

use crate::state::AppState;

/// Response payload returned by `ping_engine`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PingResponse {
    pub message: String,
    pub call_count: u64,
}

/// Response payload returned by `sniff_sample`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SniffResponse {
    pub content_kind: ContentKind,
    pub line_ending: LineEnding,
    pub byte_length: usize,
}

/// Returns compiled metadata about ComparePP's Rust engine.
#[tauri::command]
pub fn get_app_info(state: State<'_, AppState>) -> AppInfo {
    state.record_ipc_call();
    app_info()
}

/// Simple round-trip echo command verifying Rust <-> React IPC and state mutation.
#[tauri::command]
pub fn ping_engine(name: String, state: State<'_, AppState>) -> PingResponse {
    let call_count = state.record_ipc_call();
    let trimmed = name.trim();
    let target = if trimmed.is_empty() { "CompareApp" } else { trimmed };
    PingResponse {
        message: format!("Hello, {target}! Rust engine is online."),
        call_count,
    }
}

/// Runs `comparepp-core`'s binary/text sniffer and line-ending detector on raw bytes.
#[tauri::command]
pub fn sniff_sample(bytes: Vec<u8>, state: State<'_, AppState>) -> SniffResponse {
    state.record_ipc_call();
    SniffResponse {
        content_kind: detect_content_kind(&bytes),
        line_ending: detect_line_ending(&bytes),
        byte_length: bytes.len(),
    }
}

/// Runs `comparepp-binary`'s multi-type byte decoder on up to 8 raw bytes.
#[tauri::command]
pub fn inspect_sample_bytes(
    bytes: Vec<u8>,
    endianness: Endianness,
    state: State<'_, AppState>,
) -> ByteInspection {
    state.record_ipc_call();
    inspect_bytes(&bytes, endianness)
}
