//! Tauri IPC commands for user preferences persistence and binary resync diffs.

use std::path::PathBuf;
use tauri::{AppHandle, Manager, State};

use crate::state::AppState;
use comparepp_binary::{resync_binary_diff, ResyncDiffOp};
use comparepp_core::{load_preferences, save_preferences, UserPreferences};

/// Resolves the preferences JSON file path using Tauri's app config directory,
/// falling back to the system temp directory (`temp_dir()/comparepp/preferences.json`).
pub fn resolve_preferences_path(app: &AppHandle) -> PathBuf {
    app.path()
        .app_config_dir()
        .map(|dir| dir.join("preferences.json"))
        .unwrap_or_else(|_| std::env::temp_dir().join("comparepp").join("preferences.json"))
}

/// Loads user preferences from persistent storage.
#[tauri::command]
pub fn load_preferences_cmd(app: AppHandle, state: State<'_, AppState>) -> Result<UserPreferences, String> {
    state.record_ipc_call();
    let path = resolve_preferences_path(&app);
    load_preferences(&path).map_err(|err| err.to_string())
}

/// Saves user preferences to persistent storage.
#[tauri::command]
pub fn save_preferences_cmd(
    app: AppHandle,
    prefs: UserPreferences,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.record_ipc_call();
    let path = resolve_preferences_path(&app);
    save_preferences(&path, &prefs).map_err(|err| err.to_string())
}

/// Computes a resyncing binary diff between two byte samples.
#[tauri::command]
pub fn resync_binary_sample_cmd(
    left: Vec<u8>,
    right: Vec<u8>,
    window_size: Option<usize>,
    min_match: Option<usize>,
    state: State<'_, AppState>,
) -> Vec<ResyncDiffOp> {
    state.record_ipc_call();
    let w_size = window_size.unwrap_or(64);
    let m_match = min_match.unwrap_or(4);
    resync_binary_diff(&left, &right, w_size, m_match)
}
