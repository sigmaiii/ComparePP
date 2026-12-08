//! User preferences and saved-session persistence for ComparePP.

use crate::{CompareError, Result, SessionKind};
use serde::{Deserialize, Serialize};
use std::path::Path;

/// UI theme mode preference.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum ThemeMode {
    #[default]
    Dark,
    Light,
    System,
}

/// A saved or bookmark comparison session.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedSession {
    pub id: String,
    pub name: String,
    pub kind: SessionKind,
    pub left_path: String,
    pub right_path: String,
    pub base_path: Option<String>,
}

/// User preferences containing theme and session lists.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct UserPreferences {
    #[serde(default)]
    pub theme: ThemeMode,
    #[serde(default)]
    pub saved_sessions: Vec<SavedSession>,
    #[serde(default)]
    pub recent_sessions: Vec<SavedSession>,
}

/// Loads user preferences from JSON file. Returns default if file does not exist.
pub fn load_preferences(path: &Path) -> Result<UserPreferences> {
    if !path.exists() {
        return Ok(UserPreferences::default());
    }
    let content = std::fs::read_to_string(path).map_err(|source| CompareError::IoWithPath {
        path: path.to_path_buf(),
        source,
    })?;
    let prefs: UserPreferences = serde_json::from_str(&content).map_err(|e| CompareError::InvalidPath {
        path: path.to_path_buf(),
        reason: format!("failed to parse user preferences JSON: {}", e),
    })?;
    Ok(prefs)
}

/// Saves user preferences to JSON file, creating parent directories if needed.
pub fn save_preferences(path: &Path, prefs: &UserPreferences) -> Result<()> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent).map_err(|source| CompareError::IoWithPath {
                path: parent.to_path_buf(),
                source,
            })?;
        }
    }
    let json = serde_json::to_string_pretty(prefs).map_err(|e| CompareError::InvalidPath {
        path: path.to_path_buf(),
        reason: format!("failed to serialize user preferences to JSON: {}", e),
    })?;
    std::fs::write(path, json).map_err(|source| CompareError::IoWithPath {
        path: path.to_path_buf(),
        source,
    })?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn load_preferences_missing_file_returns_default() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nonexistent.json");
        let prefs = load_preferences(&path).unwrap();
        assert_eq!(prefs, UserPreferences::default());
        assert_eq!(prefs.theme, ThemeMode::Dark);
    }

    #[test]
    fn save_and_load_preferences_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("sub/dir/prefs.json");

        let prefs = UserPreferences {
            theme: ThemeMode::Light,
            saved_sessions: vec![SavedSession {
                id: "1".to_string(),
                name: "Test Session".to_string(),
                kind: SessionKind::Text,
                left_path: "/a".to_string(),
                right_path: "/b".to_string(),
                base_path: None,
            }],
            recent_sessions: vec![],
        };

        save_preferences(&path, &prefs).unwrap();
        assert!(path.exists());

        let loaded = load_preferences(&path).unwrap();
        assert_eq!(loaded, prefs);
    }
}
