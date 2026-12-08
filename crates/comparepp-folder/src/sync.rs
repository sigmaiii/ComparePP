//! Dry-run folder synchronization planner and safe executor.

use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::{EntryStatus, FolderCompareResult};

/// High-level synchronization presets.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SyncPreset {
    UpdateLeftToRight,
    UpdateRightToLeft,
    MirrorLeftToRight,
    MirrorRightToLeft,
}

/// Concrete filesystem operation in a [`SyncPlan`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SyncActionKind {
    CopyLeftToRight,
    CopyRightToLeft,
    OverwriteLeftToRight,
    OverwriteRightToLeft,
    DeleteLeft,
    DeleteRight,
    CreateDirLeft,
    CreateDirRight,
}

/// A single planned filesystem action.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncAction {
    pub relative_path: String,
    pub kind: SyncActionKind,
    pub size: Option<u64>,
}

/// Dry-run synchronization plan generated before mutating the filesystem.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncPlan {
    pub preset: SyncPreset,
    pub actions: Vec<SyncAction>,
    pub total_bytes: u64,
}

/// Result summary after executing a [`SyncPlan`].
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncExecutionReport {
    pub succeeded: usize,
    pub failed: Vec<(String, String)>,
}

/// Generates a dry-run [`SyncPlan`] from a [`FolderCompareResult`] and [`SyncPreset`].
pub fn plan_sync(result: &FolderCompareResult, preset: SyncPreset) -> SyncPlan {
    let mut actions = Vec::new();
    let mut total_bytes = 0u64;

    for entry in &result.entries {
        let l_is_dir = entry.left.as_ref().map(|m| m.is_dir).unwrap_or(false);
        let r_is_dir = entry.right.as_ref().map(|m| m.is_dir).unwrap_or(false);

        match preset {
            SyncPreset::UpdateLeftToRight => match entry.status {
                EntryStatus::LeftOnly => {
                    if l_is_dir {
                        actions.push(SyncAction {
                            relative_path: entry.relative_path.clone(),
                            kind: SyncActionKind::CreateDirRight,
                            size: None,
                        });
                    } else if let Some(l) = &entry.left {
                        total_bytes += l.size;
                        actions.push(SyncAction {
                            relative_path: entry.relative_path.clone(),
                            kind: SyncActionKind::CopyLeftToRight,
                            size: Some(l.size),
                        });
                    }
                }
                EntryStatus::Different if !l_is_dir && !r_is_dir => {
                    if let Some(l) = &entry.left {
                        total_bytes += l.size;
                        actions.push(SyncAction {
                            relative_path: entry.relative_path.clone(),
                            kind: SyncActionKind::OverwriteLeftToRight,
                            size: Some(l.size),
                        });
                    }
                }
                _ => {}
            },
            SyncPreset::UpdateRightToLeft => match entry.status {
                EntryStatus::RightOnly => {
                    if r_is_dir {
                        actions.push(SyncAction {
                            relative_path: entry.relative_path.clone(),
                            kind: SyncActionKind::CreateDirLeft,
                            size: None,
                        });
                    } else if let Some(r) = &entry.right {
                        total_bytes += r.size;
                        actions.push(SyncAction {
                            relative_path: entry.relative_path.clone(),
                            kind: SyncActionKind::CopyRightToLeft,
                            size: Some(r.size),
                        });
                    }
                }
                EntryStatus::Different if !l_is_dir && !r_is_dir => {
                    if let Some(r) = &entry.right {
                        total_bytes += r.size;
                        actions.push(SyncAction {
                            relative_path: entry.relative_path.clone(),
                            kind: SyncActionKind::OverwriteRightToLeft,
                            size: Some(r.size),
                        });
                    }
                }
                _ => {}
            },
            SyncPreset::MirrorLeftToRight => match entry.status {
                EntryStatus::LeftOnly => {
                    if l_is_dir {
                        actions.push(SyncAction {
                            relative_path: entry.relative_path.clone(),
                            kind: SyncActionKind::CreateDirRight,
                            size: None,
                        });
                    } else if let Some(l) = &entry.left {
                        total_bytes += l.size;
                        actions.push(SyncAction {
                            relative_path: entry.relative_path.clone(),
                            kind: SyncActionKind::CopyLeftToRight,
                            size: Some(l.size),
                        });
                    }
                }
                EntryStatus::Different if !l_is_dir && !r_is_dir => {
                    if let Some(l) = &entry.left {
                        total_bytes += l.size;
                        actions.push(SyncAction {
                            relative_path: entry.relative_path.clone(),
                            kind: SyncActionKind::OverwriteLeftToRight,
                            size: Some(l.size),
                        });
                    }
                }
                EntryStatus::RightOnly => {
                    actions.push(SyncAction {
                        relative_path: entry.relative_path.clone(),
                        kind: SyncActionKind::DeleteRight,
                        size: entry.right.as_ref().map(|m| m.size),
                    });
                }
                _ => {}
            },
            SyncPreset::MirrorRightToLeft => match entry.status {
                EntryStatus::RightOnly => {
                    if r_is_dir {
                        actions.push(SyncAction {
                            relative_path: entry.relative_path.clone(),
                            kind: SyncActionKind::CreateDirLeft,
                            size: None,
                        });
                    } else if let Some(r) = &entry.right {
                        total_bytes += r.size;
                        actions.push(SyncAction {
                            relative_path: entry.relative_path.clone(),
                            kind: SyncActionKind::CopyRightToLeft,
                            size: Some(r.size),
                        });
                    }
                }
                EntryStatus::Different if !l_is_dir && !r_is_dir => {
                    if let Some(r) = &entry.right {
                        total_bytes += r.size;
                        actions.push(SyncAction {
                            relative_path: entry.relative_path.clone(),
                            kind: SyncActionKind::OverwriteRightToLeft,
                            size: Some(r.size),
                        });
                    }
                }
                EntryStatus::LeftOnly => {
                    actions.push(SyncAction {
                        relative_path: entry.relative_path.clone(),
                        kind: SyncActionKind::DeleteLeft,
                        size: entry.left.as_ref().map(|m| m.size),
                    });
                }
                _ => {}
            },
        }
    }

    SyncPlan {
        preset,
        actions,
        total_bytes,
    }
}

/// Executes a [`SyncPlan`] against `left_root` and `right_root`.
///
/// When `use_trash` is `true`, deletions are routed to the OS Recycle Bin / Trash via the `trash` crate.
pub fn execute_sync(
    left_root: &Path,
    right_root: &Path,
    plan: &SyncPlan,
    use_trash: bool,
) -> SyncExecutionReport {
    let mut report = SyncExecutionReport::default();

    for action in &plan.actions {
        let left_path = left_root.join(&action.relative_path);
        let right_path = right_root.join(&action.relative_path);

        let res: std::io::Result<()> = match action.kind {
            SyncActionKind::CreateDirRight => fs::create_dir_all(&right_path),
            SyncActionKind::CreateDirLeft => fs::create_dir_all(&left_path),
            SyncActionKind::CopyLeftToRight | SyncActionKind::OverwriteLeftToRight => {
                if let Some(parent) = right_path.parent() {
                    if let Err(err) = fs::create_dir_all(parent) {
                        report.failed.push((action.relative_path.clone(), err.to_string()));
                        continue;
                    }
                }
                fs::copy(&left_path, &right_path).map(|_| ())
            }
            SyncActionKind::CopyRightToLeft | SyncActionKind::OverwriteRightToLeft => {
                if let Some(parent) = left_path.parent() {
                    if let Err(err) = fs::create_dir_all(parent) {
                        report.failed.push((action.relative_path.clone(), err.to_string()));
                        continue;
                    }
                }
                fs::copy(&right_path, &left_path).map(|_| ())
            }
            SyncActionKind::DeleteRight => delete_path(&right_path, use_trash),
            SyncActionKind::DeleteLeft => delete_path(&left_path, use_trash),
        };

        match res {
            Ok(()) => report.succeeded += 1,
            Err(err) => report.failed.push((action.relative_path.clone(), err.to_string())),
        }
    }

    report
}

fn delete_path(path: &Path, use_trash: bool) -> std::io::Result<()> {
    if !path.exists() {
        return Ok(());
    }
    if use_trash {
        trash::delete(path).map_err(|err| std::io::Error::other(err.to_string()))
    } else if path.is_dir() {
        fs::remove_dir_all(path)
    } else {
        fs::remove_file(path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{compare_folders, CompareRule, FolderCompareOptions};
    use std::sync::atomic::AtomicBool;
    use tempfile::tempdir;

    #[test]
    fn mirror_left_to_right_copies_overwrites_and_deletes_orphans() {
        let left = tempdir().unwrap();
        let right = tempdir().unwrap();

        fs::write(left.path().join("same.txt"), b"same").unwrap();
        fs::write(right.path().join("same.txt"), b"same").unwrap();
        fs::write(left.path().join("changed.txt"), b"new-left").unwrap();
        fs::write(right.path().join("changed.txt"), b"old-right").unwrap();
        fs::write(left.path().join("left_only.txt"), b"only-left").unwrap();
        fs::write(right.path().join("right_only.txt"), b"only-right").unwrap();

        let opts = FolderCompareOptions {
            rule: CompareRule::BinaryByteByByte,
            ..Default::default()
        };
        let cancel = AtomicBool::new(false);
        let result = compare_folders(left.path(), right.path(), &opts, &cancel, |_| {}).unwrap();

        let plan = plan_sync(&result, SyncPreset::MirrorLeftToRight);
        assert_eq!(plan.actions.len(), 3);

        let report = execute_sync(left.path(), right.path(), &plan, false);
        assert_eq!(report.succeeded, 3);
        assert!(report.failed.is_empty());

        assert_eq!(fs::read(right.path().join("changed.txt")).unwrap(), b"new-left");
        assert_eq!(fs::read(right.path().join("left_only.txt")).unwrap(), b"only-left");
        assert!(!right.path().join("right_only.txt").exists());
    }
}
