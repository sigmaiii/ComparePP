use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};

use globset::{Glob, GlobSet, GlobSetBuilder};
use rayon::prelude::*;
use serde::{Deserialize, Serialize};

use comparepp_core::{CompareError, Result};

use crate::{aggregate_directory_status, validate_root_path, CompareRule, EntryStatus, FolderCompareSummary, FolderEntry, SideMetadata};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct FolderCompareOptions {
    pub rule: CompareRule,
    pub timestamp_tolerance_secs: u64,
    pub include_globs: Vec<String>,
    pub exclude_globs: Vec<String>,
    pub case_sensitive: bool,
}

impl Default for FolderCompareOptions {
    fn default() -> Self {
        Self {
            rule: CompareRule::Metadata,
            timestamp_tolerance_secs: 2,
            include_globs: vec![],
            exclude_globs: vec![],
            case_sensitive: cfg!(not(any(target_os = "windows", target_os = "macos"))),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgress {
    pub files_scanned: usize,
    pub bytes_compared: u64,
    pub current_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderCompareResult {
    pub entries: Vec<FolderEntry>,
    pub summary: FolderCompareSummary,
    pub left_root: String,
    pub right_root: String,
    pub cancelled: bool,
}

#[derive(Debug, Clone)]
struct FileInfo {
    is_dir: bool,
    size: u64,
    modified_unix_secs: Option<i64>,
}

pub fn compare_folders<F>(
    left_root: &Path,
    right_root: &Path,
    options: &FolderCompareOptions,
    cancel: &AtomicBool,
    on_progress: F,
) -> Result<FolderCompareResult>
where
    F: Fn(ScanProgress) + Sync + Send,
{
    validate_root_path(left_root)?;
    validate_root_path(right_root)?;

    if !left_root.exists() {
        return Err(CompareError::InvalidPath {
            path: left_root.to_path_buf(),
            reason: "left directory does not exist".to_string(),
        });
    }
    if !left_root.is_dir() {
        return Err(CompareError::InvalidPath {
            path: left_root.to_path_buf(),
            reason: "left path is not a directory".to_string(),
        });
    }
    if !right_root.exists() {
        return Err(CompareError::InvalidPath {
            path: right_root.to_path_buf(),
            reason: "right directory does not exist".to_string(),
        });
    }
    if !right_root.is_dir() {
        return Err(CompareError::InvalidPath {
            path: right_root.to_path_buf(),
            reason: "right path is not a directory".to_string(),
        });
    }

    // Build glob sets
    let mut include_builder = GlobSetBuilder::new();
    let mut has_includes = false;
    for pat in &options.include_globs {
        if let Ok(g) = Glob::new(pat) {
            include_builder.add(g);
            has_includes = true;
        }
    }
    let include_set = if has_includes {
        Some(include_builder.build().unwrap_or_else(|_| GlobSet::empty()))
    } else {
        None
    };

    let mut exclude_builder = GlobSetBuilder::new();
    let mut has_excludes = false;
    for pat in &options.exclude_globs {
        if let Ok(g) = Glob::new(pat) {
            exclude_builder.add(g);
            has_excludes = true;
        }
    }
    let exclude_set = if has_excludes {
        Some(exclude_builder.build().unwrap_or_else(|_| GlobSet::empty()))
    } else {
        None
    };

    let should_include = |rel_str: &str| -> bool {
        let path = Path::new(rel_str);
        if let Some(ref incl) = include_set {
            if !incl.is_match(path) {
                return false;
            }
        }
        if let Some(ref excl) = exclude_set {
            if excl.is_match(path) {
                return false;
            }
        }
        true
    };

    // Scan left root
    let mut left_map: HashMap<String, FileInfo> = HashMap::new();
    if left_root.exists() {
        for entry in walkdir::WalkDir::new(left_root).follow_links(false).min_depth(1) {
            if cancel.load(Ordering::Relaxed) {
                return Ok(FolderCompareResult {
                    entries: vec![],
                    summary: FolderCompareSummary::default(),
                    left_root: left_root.to_string_lossy().to_string(),
                    right_root: right_root.to_string_lossy().to_string(),
                    cancelled: true,
                });
            }
            if let Ok(en) = entry {
                if let Ok(rel) = en.path().strip_prefix(left_root) {
                    let rel_str = normalize_path(rel);
                    if !rel_str.is_empty() && should_include(&rel_str) {
                        let meta = en.metadata().ok();
                        let is_dir = en.file_type().is_dir();
                        let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
                        let modified_unix_secs = meta.and_then(|m| m.modified().ok()).and_then(|t| {
                            t.duration_since(std::time::UNIX_EPOCH).ok().map(|d| d.as_secs() as i64)
                        });
                        left_map.insert(
                            rel_str,
                            FileInfo {
                                is_dir,
                                size,
                                modified_unix_secs,
                            },
                        );
                    }
                }
            }
        }
    }

    // Scan right root
    let mut right_map: HashMap<String, FileInfo> = HashMap::new();
    if right_root.exists() {
        for entry in walkdir::WalkDir::new(right_root).follow_links(false).min_depth(1) {
            if cancel.load(Ordering::Relaxed) {
                return Ok(FolderCompareResult {
                    entries: vec![],
                    summary: FolderCompareSummary::default(),
                    left_root: left_root.to_string_lossy().to_string(),
                    right_root: right_root.to_string_lossy().to_string(),
                    cancelled: true,
                });
            }
            if let Ok(en) = entry {
                if let Ok(rel) = en.path().strip_prefix(right_root) {
                    let rel_str = normalize_path(rel);
                    if !rel_str.is_empty() && should_include(&rel_str) {
                        let meta = en.metadata().ok();
                        let is_dir = en.file_type().is_dir();
                        let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
                        let modified_unix_secs = meta.and_then(|m| m.modified().ok()).and_then(|t| {
                            t.duration_since(std::time::UNIX_EPOCH).ok().map(|d| d.as_secs() as i64)
                        });
                        right_map.insert(
                            rel_str,
                            FileInfo {
                                is_dir,
                                size,
                                modified_unix_secs,
                            },
                        );
                    }
                }
            }
        }
    }

    // Collect all unique relative paths
    let mut all_paths: HashSet<String> = HashSet::new();
    for k in left_map.keys() {
        all_paths.insert(k.clone());
    }
    for k in right_map.keys() {
        all_paths.insert(k.clone());
    }

    // Ensure parent directories are also included if any child is present
    let mut expanded_paths = all_paths.clone();
    for p in &all_paths {
        let mut curr = Path::new(p);
        while let Some(parent) = curr.parent() {
            let p_str = normalize_path(parent);
            if p_str.is_empty() {
                break;
            }
            expanded_paths.insert(p_str);
            curr = parent;
        }
    }

    let mut sorted_paths: Vec<String> = expanded_paths.into_iter().collect();
    // Sort deepest first (by number of slashes descending, then alphabetically)
    sorted_paths.sort_by(|a, b| {
        let depth_a = a.matches('/').count();
        let depth_b = b.matches('/').count();
        depth_b.cmp(&depth_a).then_with(|| a.cmp(b))
    });

    let mut status_map: HashMap<String, EntryStatus> = HashMap::new();
    let mut raw_entries: Vec<FolderEntry> = Vec::with_capacity(sorted_paths.len());

    let files_scanned_atomic = AtomicU64::new(0);
    let bytes_compared_atomic = AtomicU64::new(0);

    let mut file_pairs = Vec::new();
    let mut non_file_entries = Vec::new();

    for rel_path in &sorted_paths {
        let l_info = left_map.get(rel_path);
        let r_info = right_map.get(rel_path);

        let is_both_files = l_info.map(|i| !i.is_dir).unwrap_or(false)
            && r_info.map(|i| !i.is_dir).unwrap_or(false);

        if is_both_files {
            let l_path = left_root.join(rel_path);
            let r_path = right_root.join(rel_path);
            file_pairs.push((rel_path.clone(), l_path, r_path, l_info.cloned(), r_info.cloned()));
        } else {
            non_file_entries.push((rel_path.clone(), l_info.cloned(), r_info.cloned()));
        }
    }

    // Compare files in parallel using rayon
    let comparison_results: Vec<(String, EntryStatus, Option<SideMetadata>, Option<SideMetadata>)> = file_pairs
        .into_par_iter()
        .map(|(rel_path, l_path, r_path, l_info, r_info)| {
            if cancel.load(Ordering::Relaxed) {
                return (rel_path, EntryStatus::Error, None, None);
            }

            let status = match crate::compare::compare_files(
                &l_path,
                &r_path,
                options.rule,
                options.timestamp_tolerance_secs,
                cancel,
                &bytes_compared_atomic,
            ) {
                Ok(true) => EntryStatus::Identical,
                Ok(false) => EntryStatus::Different,
                Err(CompareError::Cancelled) => EntryStatus::Error,
                Err(_) => EntryStatus::Error,
            };

            let files_scanned = files_scanned_atomic.fetch_add(1, Ordering::Relaxed) + 1;
            let bytes = bytes_compared_atomic.load(Ordering::Relaxed);
            on_progress(ScanProgress {
                files_scanned: files_scanned as usize,
                bytes_compared: bytes,
                current_path: rel_path.clone(),
            });

            let l_meta = l_info.map(|i| SideMetadata {
                size: i.size,
                modified_unix_secs: i.modified_unix_secs,
                is_dir: i.is_dir,
            });
            let r_meta = r_info.map(|i| SideMetadata {
                size: i.size,
                modified_unix_secs: i.modified_unix_secs,
                is_dir: i.is_dir,
            });

            (rel_path, status, l_meta, r_meta)
        })
        .collect();

    for (rel_path, status, l_meta, r_meta) in comparison_results {
        status_map.insert(rel_path.clone(), status);
        raw_entries.push(FolderEntry {
            relative_path: rel_path,
            status,
            left: l_meta,
            right: r_meta,
        });
    }

    // Process non-file entries (directories and type mismatches)
    for (rel_path, l_info, r_info) in non_file_entries {
        let l_meta = l_info.as_ref().map(|i| SideMetadata {
            size: i.size,
            modified_unix_secs: i.modified_unix_secs,
            is_dir: i.is_dir,
        });
        let r_meta = r_info.as_ref().map(|i| SideMetadata {
            size: i.size,
            modified_unix_secs: i.modified_unix_secs,
            is_dir: i.is_dir,
        });

        let status = match (&l_info, &r_info) {
            (Some(l), Some(r)) => {
                if l.is_dir != r.is_dir {
                    EntryStatus::TypeMismatch
                } else {
                    let children_statuses: Vec<EntryStatus> = status_map
                        .iter()
                        .filter(|(p, _)| {
                            let p_path = Path::new(p);
                            p_path.parent() == Some(Path::new(&rel_path))
                        })
                        .map(|(_, &s)| s)
                        .collect();
                    aggregate_directory_status(&children_statuses)
                }
            }
            (Some(_), None) => {
                let children_statuses: Vec<EntryStatus> = status_map
                    .iter()
                    .filter(|(p, _)| {
                        let p_path = Path::new(p);
                        p_path.parent() == Some(Path::new(&rel_path))
                    })
                    .map(|(_, &s)| s)
                    .collect();
                if children_statuses.is_empty() {
                    EntryStatus::LeftOnly
                } else {
                    let agg = aggregate_directory_status(&children_statuses);
                    if agg == EntryStatus::Identical {
                        EntryStatus::LeftOnly
                    } else {
                        agg
                    }
                }
            }
            (None, Some(_)) => {
                let children_statuses: Vec<EntryStatus> = status_map
                    .iter()
                    .filter(|(p, _)| {
                        let p_path = Path::new(p);
                        p_path.parent() == Some(Path::new(&rel_path))
                    })
                    .map(|(_, &s)| s)
                    .collect();
                if children_statuses.is_empty() {
                    EntryStatus::RightOnly
                } else {
                    let agg = aggregate_directory_status(&children_statuses);
                    if agg == EntryStatus::Identical {
                        EntryStatus::RightOnly
                    } else {
                        agg
                    }
                }
            }
            (None, None) => EntryStatus::Identical,
        };

        status_map.insert(rel_path.clone(), status);
        raw_entries.push(FolderEntry {
            relative_path: rel_path,
            status,
            left: l_meta,
            right: r_meta,
        });
    }

    // Re-calculate directory statuses bottom-up
    for rel_path in &sorted_paths {
        if let Some(info) = left_map.get(rel_path).or_else(|| right_map.get(rel_path)) {
            if info.is_dir {
                let children_statuses: Vec<EntryStatus> = status_map
                    .iter()
                    .filter(|(p, _)| {
                        let p_path = Path::new(p);
                        p_path.parent() == Some(Path::new(rel_path))
                    })
                    .map(|(_, &s)| s)
                    .collect();
                let agg = aggregate_directory_status(&children_statuses);
                let l_exists = left_map.contains_key(rel_path);
                let r_exists = right_map.contains_key(rel_path);
                let final_status = match (l_exists, r_exists) {
                    (true, true) => {
                        let l_is_dir = left_map.get(rel_path).map(|i| i.is_dir).unwrap_or(false);
                        let r_is_dir = right_map.get(rel_path).map(|i| i.is_dir).unwrap_or(false);
                        if !l_is_dir || !r_is_dir {
                            EntryStatus::TypeMismatch
                        } else if agg == EntryStatus::Identical {
                            EntryStatus::Identical
                        } else {
                            agg
                        }
                    }
                    (true, false) => {
                        if agg == EntryStatus::Identical {
                            EntryStatus::LeftOnly
                        } else {
                            agg
                        }
                    }
                    (false, true) => {
                        if agg == EntryStatus::Identical {
                            EntryStatus::RightOnly
                        } else {
                            agg
                        }
                    }
                    (false, false) => agg,
                };
                status_map.insert(rel_path.clone(), final_status);
            }
        }
    }

    for entry in &mut raw_entries {
        if let Some(&st) = status_map.get(&entry.relative_path) {
            entry.status = st;
        }
    }

    raw_entries.sort_by(|a, b| a.relative_path.cmp(&b.relative_path));

    let mut summary = FolderCompareSummary::default();
    for entry in &raw_entries {
        match entry.status {
            EntryStatus::Identical => summary.identical += 1,
            EntryStatus::Different => summary.different += 1,
            EntryStatus::LeftOnly => summary.left_only += 1,
            EntryStatus::RightOnly => summary.right_only += 1,
            EntryStatus::TypeMismatch => summary.type_mismatch += 1,
            EntryStatus::Error => summary.errors += 1,
        }
    }

    let cancelled = cancel.load(Ordering::Relaxed);

    Ok(FolderCompareResult {
        entries: raw_entries,
        summary,
        left_root: left_root.to_string_lossy().to_string(),
        right_root: right_root.to_string_lossy().to_string(),
        cancelled,
    })
}

fn normalize_path(path: &Path) -> String {
    path.components()
        .map(|c| c.as_os_str().to_string_lossy())
        .collect::<Vec<_>>()
        .join("/")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicBool;
    use tempfile::tempdir;

    #[test]
    fn test_compare_folders_invalid_path() {
        let tmp = tempdir().unwrap();
        let valid_dir = tmp.path().join("valid");
        std::fs::create_dir(&valid_dir).unwrap();
        let non_existent = tmp.path().join("non_existent");
        let a_file = tmp.path().join("file.txt");
        std::fs::write(&a_file, "hello").unwrap();

        let options = FolderCompareOptions::default();
        let cancel = AtomicBool::new(false);

        // Non-existent left
        let res = compare_folders(&non_existent, &valid_dir, &options, &cancel, |_| {});
        assert!(matches!(res, Err(CompareError::InvalidPath { .. })));

        // Non-existent right
        let res = compare_folders(&valid_dir, &non_existent, &options, &cancel, |_| {});
        assert!(matches!(res, Err(CompareError::InvalidPath { .. })));

        // Left not a dir
        let res = compare_folders(&a_file, &valid_dir, &options, &cancel, |_| {});
        assert!(matches!(res, Err(CompareError::InvalidPath { .. })));

        // Right not a dir
        let res = compare_folders(&valid_dir, &a_file, &options, &cancel, |_| {});
        assert!(matches!(res, Err(CompareError::InvalidPath { .. })));
    }
}
