//! Shared data transfer objects (DTOs) serialized across the Tauri IPC boundary.
//!
//! Notice `#[serde(rename_all = "camelCase")]`: Rust convention uses `snake_case`
//! for struct fields, while TypeScript/JSON uses `camelCase`. Serde translates
//! between them automatically at compile time with zero manual glue code.

use serde::{Deserialize, Serialize};

/// Metadata returned to the UI and CLI about the compiled Rust engine.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub platform: String,
    pub arch: String,
    pub capabilities: Vec<String>,
}

/// Top-level comparison session modes supported by ComparePP.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SessionKind {
    Folder,
    Text,
    Binary,
    Merge,
}

/// High-level content classification produced by binary/text sniffing.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ContentKind {
    Text,
    Binary,
}

/// Detected line-ending convention of a text file.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum LineEnding {
    /// Unix / macOS (`\n`)
    Lf,
    /// Windows (`\r\n`)
    Crlf,
    /// Legacy Mac (`\r`)
    Cr,
    /// File contains more than one line-ending style
    Mixed,
    /// Single-line or empty file (no line breaks observed)
    None,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn session_kind_serializes_to_camel_case() {
        let json = serde_json::to_string(&SessionKind::Binary).unwrap();
        assert_eq!(json, "\"binary\"");
    }
}
