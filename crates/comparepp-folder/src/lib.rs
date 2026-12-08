//! `comparepp-folder` implements recursive directory comparison, binary content verification,
//! and dry-run folder synchronization (full execution planned in Milestone 1).
//!
//! In Milestone 0, this crate establishes the core domain contracts and status aggregation
//! logic that both the Tauri UI and CLI will depend on.

pub mod compare;
pub mod scanner;
pub mod sync;

pub use compare::compare_files;
pub use scanner::{compare_folders, FolderCompareOptions, FolderCompareResult, ScanProgress};
pub use sync::{
    execute_sync, plan_sync, SyncAction, SyncActionKind, SyncExecutionReport, SyncPlan, SyncPreset,
};

use std::path::Path;

use comparepp_core::{CompareError, Result};
use serde::{Deserialize, Serialize};

/// Strategy used to decide whether two files with the same relative path are equal.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CompareRule {
    /// Fast check: file size and last-modified timestamp (with configurable tolerance).
    Metadata,
    /// Streaming CRC32 checksum comparison.
    Crc32,
    /// Streaming BLAKE3 cryptographic hash comparison.
    Blake3,
    /// Buffered byte-by-byte binary comparison, short-circuiting on the first mismatch.
    BinaryByteByByte,
}

/// Comparison status for an individual file or directory node in a folder tree.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum EntryStatus {
    Identical,
    Different,
    LeftOnly,
    RightOnly,
    TypeMismatch,
    Error,
}

/// Metadata summary for one side (Left or Right) of a folder comparison entry.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SideMetadata {
    pub size: u64,
    pub modified_unix_secs: Option<i64>,
    pub is_dir: bool,
}

/// A single aligned row in the folder comparison tree.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderEntry {
    /// Normalized forward-slash relative path from the session roots (e.g., `src/main.rs`).
    pub relative_path: String,
    pub status: EntryStatus,
    pub left: Option<SideMetadata>,
    pub right: Option<SideMetadata>,
}

/// High-level totals emitted alongside a folder scan result.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderCompareSummary {
    pub identical: usize,
    pub different: usize,
    pub left_only: usize,
    pub right_only: usize,
    pub type_mismatch: usize,
    pub errors: usize,
}

/// Aggregates child entry statuses into a single parent directory status.
///
/// Priority order (highest severity first):
/// `Error` > `TypeMismatch` > `Different` > mixed orphans (`LeftOnly` + `RightOnly` => `Different`)
/// > single-side orphan > `Identical`.
pub fn aggregate_directory_status(children: &[EntryStatus]) -> EntryStatus {
    if children.is_empty() {
        return EntryStatus::Identical;
    }

    let mut saw_left_only = false;
    let mut saw_right_only = false;
    let mut saw_different = false;
    let mut saw_type_mismatch = false;

    for &status in children {
        match status {
            EntryStatus::Error => return EntryStatus::Error,
            EntryStatus::TypeMismatch => saw_type_mismatch = true,
            EntryStatus::Different => saw_different = true,
            EntryStatus::LeftOnly => saw_left_only = true,
            EntryStatus::RightOnly => saw_right_only = true,
            EntryStatus::Identical => {}
        }
    }

    if saw_type_mismatch {
        EntryStatus::TypeMismatch
    } else if saw_different || (saw_left_only && saw_right_only) {
        EntryStatus::Different
    } else if saw_left_only {
        EntryStatus::LeftOnly
    } else if saw_right_only {
        EntryStatus::RightOnly
    } else {
        EntryStatus::Identical
    }
}

/// Validates that a folder comparison root path is non-empty before initiating a scan.
pub fn validate_root_path(path: &Path) -> Result<()> {
    if path.as_os_str().is_empty() {
        return Err(CompareError::InvalidPath {
            path: path.to_path_buf(),
            reason: "root directory path must not be empty".to_string(),
        });
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_or_all_identical_children_produce_identical() {
        assert_eq!(aggregate_directory_status(&[]), EntryStatus::Identical);
        assert_eq!(
            aggregate_directory_status(&[EntryStatus::Identical, EntryStatus::Identical]),
            EntryStatus::Identical
        );
    }

    #[test]
    fn error_and_type_mismatch_bubble_up_with_priority() {
        assert_eq!(
            aggregate_directory_status(&[
                EntryStatus::Identical,
                EntryStatus::Different,
                EntryStatus::Error
            ]),
            EntryStatus::Error
        );
        assert_eq!(
            aggregate_directory_status(&[EntryStatus::LeftOnly, EntryStatus::TypeMismatch]),
            EntryStatus::TypeMismatch
        );
    }

    #[test]
    fn orphans_on_both_sides_mark_parent_as_different() {
        assert_eq!(
            aggregate_directory_status(&[EntryStatus::LeftOnly, EntryStatus::RightOnly]),
            EntryStatus::Different
        );
        assert_eq!(
            aggregate_directory_status(&[EntryStatus::Identical, EntryStatus::LeftOnly]),
            EntryStatus::LeftOnly
        );
    }

    #[test]
    fn validate_root_path_rejects_empty_path() {
        assert!(validate_root_path(Path::new("")).is_err());
        assert!(validate_root_path(Path::new("D:/Projetos/ComparePP")).is_ok());
    }
}
