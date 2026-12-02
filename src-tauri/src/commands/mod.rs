//! Tauri IPC command modules.
//!
//! Each submodule maps a domain (system diagnostics, folder compare, text diff,
//! binary diff, merge) to thin `#[tauri::command]` handlers that delegate all
//! business logic to the pure Rust workspace crates.

pub mod system;
