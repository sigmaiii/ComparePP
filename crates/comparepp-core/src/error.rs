//! Unified error definitions for ComparePP engine crates.
//!
//! In Rust, fallible operations return `Result<T, E>` instead of throwing exceptions.
//! Using `thiserror::Error`, we define a strongly typed enum so callers (the Tauri IPC layer
//! or CLI) can inspect, log, or serialize failures cleanly.

use std::path::PathBuf;
use thiserror::Error;

/// Convenience alias used throughout ComparePP crates.
pub type Result<T> = std::result::Result<T, CompareError>;

/// Domain errors produced by ComparePP core engines.
#[derive(Debug, Error)]
pub enum CompareError {
    /// Wrapper around standard OS I/O errors, enriched with the offending path when known.
    #[error("I/O error at '{path}': {source}")]
    IoWithPath {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },

    /// Generic OS I/O error without a specific path context.
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    /// Triggered when an invalid path or directory/file type is passed to a session.
    #[error("invalid path '{path}': {reason}")]
    InvalidPath { path: PathBuf, reason: String },

    /// Triggered when a user cancels an in-flight scan or binary diff.
    #[error("operation cancelled by user")]
    Cancelled,

    /// Triggered when a byte offset or range exceeds a file's length.
    #[error("offset {offset} is out of bounds for file length {length}")]
    OutOfBounds { offset: u64, length: u64 },
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn error_display_messages_are_descriptive() {
        let err = CompareError::OutOfBounds {
            offset: 1024,
            length: 512,
        };
        assert_eq!(
            err.to_string(),
            "offset 1024 is out of bounds for file length 512"
        );
    }
}
