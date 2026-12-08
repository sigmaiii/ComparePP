//! `comparepp-core` provides shared domain models, unified error types,
//! and pure-Rust file classification helpers used by every other crate in the workspace.
//!
//! Keeping this crate free of UI or Tauri dependencies ensures all core logic
//! can be unit-tested quickly with `cargo test`.

pub mod config;
pub mod detect;
pub mod error;
pub mod types;

pub use config::{load_preferences, save_preferences, SavedSession, ThemeMode, UserPreferences};
pub use detect::{detect_content_kind, detect_line_ending};
pub use error::{CompareError, Result};
pub use types::{AppInfo, ContentKind, LineEnding, SessionKind};

/// Returns static metadata about the running ComparePP engine.
///
/// This is used during Milestone 0 to verify the Rust <-> React IPC bridge
/// and by `comparepp-cli info`.
pub fn app_info() -> AppInfo {
    AppInfo {
        name: "CompareApp".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        capabilities: vec![
            "folder-compare".to_string(),
            "text-diff".to_string(),
            "binary-hex-diff".to_string(),
            "three-way-merge".to_string(),
        ],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_info_populates_expected_fields() {
        let info = app_info();
        assert_eq!(info.name, "CompareApp");
        assert!(!info.version.is_empty());
        assert!(!info.platform.is_empty());
        assert_eq!(info.capabilities.len(), 4);
    }
}
