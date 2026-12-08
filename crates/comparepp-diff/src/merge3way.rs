use std::path::Path;
use serde::{Deserialize, Serialize};
use comparepp_core::{LineEnding, Result};
use crate::MergeResolution;

/// Represents a contiguous merge region across Base, Left, and Right documents.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MergeRegion {
    pub id: usize,
    pub resolution: MergeResolution,
    pub base_lines: Vec<String>,
    pub left_lines: Vec<String>,
    pub right_lines: Vec<String>,
    pub merged_lines: Vec<String>,
}

/// Complete result of a 3-way merge operation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MergeResult {
    pub regions: Vec<MergeRegion>,
    pub conflict_count: usize,
    pub merged_text: String,
    pub base_line_ending: LineEnding,
}

/// User choice for resolving a conflict region during interactive 3-way merge.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ConflictChoice {
    TakeLeft,
    TakeRight,
    TakeBothLeftFirst,
    TakeBothRightFirst,
    TakeBase,
}

/// Splits text into lines safely.
fn split_lines(text: &str) -> Vec<String> {
    if text.is_empty() {
        return vec![];
    }
    text.lines().map(String::from).collect()
}

/// Performs a pure 3-way merge of base, left, and right text strings.
pub fn merge_three_way(base: &str, left: &str, right: &str) -> MergeResult {
    let base_lines = split_lines(base);
    let left_lines = split_lines(left);
    let right_lines = split_lines(right);
    let base_line_ending = comparepp_core::detect_line_ending(base.as_bytes());

    if base_lines == left_lines && base_lines == right_lines {
        let region = MergeRegion {
            id: 0,
            resolution: MergeResolution::Unchanged,
            base_lines: base_lines.clone(),
            left_lines: left_lines.clone(),
            right_lines: right_lines.clone(),
            merged_lines: base_lines.clone(),
        };
        let merged_text = base_lines.join("\n");
        return MergeResult {
            regions: vec![region],
            conflict_count: 0,
            merged_text,
            base_line_ending,
        };
    }

    let diff_bl = similar::TextDiff::from_lines(base, left);
    let diff_br = similar::TextDiff::from_lines(base, right);

    let mut change_spans = Vec::new();

    let mut add_op_spans = |ops: &[similar::DiffOp]| {
        for op in ops {
            match op {
                similar::DiffOp::Delete { old_index, old_len, .. } => {
                    change_spans.push((*old_index, old_index + old_len));
                }
                similar::DiffOp::Replace { old_index, old_len, .. } => {
                    change_spans.push((*old_index, old_index + old_len));
                }
                _ => {}
            }
        }
    };

    add_op_spans(diff_bl.ops());
    add_op_spans(diff_br.ops());

    if change_spans.is_empty() && (base_lines != left_lines || base_lines != right_lines) {
        if !base_lines.is_empty() {
            change_spans.push((0, base_lines.len()));
        } else {
            change_spans.push((0, 0));
        }
    }

    change_spans.sort_by_key(|s| s.0);
    let mut merged_spans: Vec<(usize, usize)> = Vec::new();
    for span in change_spans {
        if let Some(last) = merged_spans.last_mut() {
            if span.0 <= last.1 {
                last.1 = last.1.max(span.1);
            } else {
                merged_spans.push(span);
            }
        } else {
            merged_spans.push(span);
        }
    }

    let mut regions = Vec::new();
    let mut current_base_idx = 0;
    let mut region_id = 0;

    let add_region = |b_start: usize, b_end: usize, regions: &mut Vec<MergeRegion>, region_id: &mut usize| {
        let base_sub = base_lines.get(b_start..b_end).unwrap_or(&[]).to_vec();
        let left_sub = extract_corresponding_lines(&base_lines, &left_lines, b_start, b_end, &diff_bl);
        let right_sub = extract_corresponding_lines(&base_lines, &right_lines, b_start, b_end, &diff_br);

        let resolution = crate::resolve_three_way_chunk(
            &base_sub.join("\n"),
            &left_sub.join("\n"),
            &right_sub.join("\n"),
        );

        let merged_lines = match resolution {
            MergeResolution::Unchanged => base_sub.clone(),
            MergeResolution::TakeLeft | MergeResolution::BothIdentical => left_sub.clone(),
            MergeResolution::TakeRight => right_sub.clone(),
            MergeResolution::Conflict => {
                let mut lines = vec!["<<<<<<< LOCAL".to_string()];
                lines.extend(left_sub.clone());
                lines.push("=======".to_string());
                lines.extend(right_sub.clone());
                lines.push(">>>>>>> REMOTE".to_string());
                lines
            }
        };

        regions.push(MergeRegion {
            id: *region_id,
            resolution,
            base_lines: base_sub,
            left_lines: left_sub,
            right_lines: right_sub,
            merged_lines,
        });
        *region_id += 1;
    };

    for (s_start, s_end) in merged_spans {
        if s_start > current_base_idx {
            add_region(current_base_idx, s_start, &mut regions, &mut region_id);
        }
        add_region(s_start, s_end, &mut regions, &mut region_id);
        current_base_idx = s_end;
    }

    if current_base_idx < base_lines.len() {
        add_region(current_base_idx, base_lines.len(), &mut regions, &mut region_id);
    }

    if regions.is_empty() {
        regions.push(MergeRegion {
            id: 0,
            resolution: MergeResolution::Unchanged,
            base_lines: base_lines.clone(),
            left_lines: left_lines.clone(),
            right_lines: right_lines.clone(),
            merged_lines: base_lines.clone(),
        });
    }

    let conflict_count = regions.iter().filter(|r| r.resolution == MergeResolution::Conflict).count();
    let merged_text = regions.iter().flat_map(|r| r.merged_lines.clone()).collect::<Vec<_>>().join("\n");

    MergeResult {
        regions,
        conflict_count,
        merged_text,
        base_line_ending,
    }
}

fn extract_corresponding_lines(
    base_lines: &[String],
    target_lines: &[String],
    b_start: usize,
    b_end: usize,
    diff: &similar::TextDiff<'_, '_, '_, str>,
) -> Vec<String> {
    let mut result = Vec::new();
    let mut base_cursor = 0;

    for op in diff.ops() {
        match op {
            similar::DiffOp::Equal { old_index, new_index, len } => {
                let len = *len;
                let old_idx = *old_index;
                let new_idx = *new_index;
                for k in 0..len {
                    let b = old_idx + k;
                    if b >= b_start && b < b_end {
                        if let Some(line) = target_lines.get(new_idx + k) {
                            result.push(line.clone());
                        }
                    }
                }
                base_cursor = old_idx + len;
            }
            similar::DiffOp::Delete { old_index, old_len, .. } => {
                let old_index = *old_index;
                let old_len = *old_len;
                base_cursor = old_index + old_len;
            }
            similar::DiffOp::Insert { new_index, new_len, .. } => {
                let new_index = *new_index;
                let new_len = *new_len;
                if base_cursor >= b_start && base_cursor <= b_end {
                    for k in 0..new_len {
                        if let Some(line) = target_lines.get(new_index + k) {
                            result.push(line.clone());
                        }
                    }
                }
            }
            similar::DiffOp::Replace { old_index, old_len, new_index, new_len } => {
                let old_idx = *old_index;
                let old_len = *old_len;
                let new_index = *new_index;
                let new_len = *new_len;
                let old_end = old_idx + old_len;
                if old_end > b_start && old_idx < b_end {
                    for k in 0..new_len {
                        if let Some(line) = target_lines.get(new_index + k) {
                            result.push(line.clone());
                        }
                    }
                }
                base_cursor = old_end;
            }
        }
    }

    if result.is_empty() && b_start < b_end {
        if b_start < base_lines.len() {
            let end = b_end.min(base_lines.len());
            result = base_lines[b_start..end].to_vec();
        }
    }

    result
}

/// Applies a conflict choice to a specific merge region.
pub fn apply_conflict_choice(result: &MergeResult, region_id: usize, choice: ConflictChoice) -> MergeResult {
    let mut new_regions = result.regions.clone();
    if let Some(region) = new_regions.iter_mut().find(|r| r.id == region_id) {
        match choice {
            ConflictChoice::TakeLeft => {
                region.merged_lines = region.left_lines.clone();
                region.resolution = MergeResolution::TakeLeft;
            }
            ConflictChoice::TakeRight => {
                region.merged_lines = region.right_lines.clone();
                region.resolution = MergeResolution::TakeRight;
            }
            ConflictChoice::TakeBothLeftFirst => {
                let mut lines = region.left_lines.clone();
                lines.extend(region.right_lines.clone());
                region.merged_lines = lines;
                region.resolution = MergeResolution::TakeLeft;
            }
            ConflictChoice::TakeBothRightFirst => {
                let mut lines = region.right_lines.clone();
                lines.extend(region.left_lines.clone());
                region.merged_lines = lines;
                region.resolution = MergeResolution::TakeRight;
            }
            ConflictChoice::TakeBase => {
                region.merged_lines = region.base_lines.clone();
                region.resolution = MergeResolution::Unchanged;
            }
        }
    }

    let conflict_count = new_regions.iter().filter(|r| r.resolution == MergeResolution::Conflict).count();
    let merged_text = new_regions.iter().flat_map(|r| r.merged_lines.clone()).collect::<Vec<_>>().join("\n");

    MergeResult {
        regions: new_regions,
        conflict_count,
        merged_text,
        base_line_ending: result.base_line_ending,
    }
}

/// Performs a 3-way merge between three files on disk.
pub fn merge_files(base_path: &Path, left_path: &Path, right_path: &Path) -> Result<MergeResult> {
    let base_doc = crate::encoding::read_text_file(base_path)?;
    let left_doc = crate::encoding::read_text_file(left_path)?;
    let right_doc = crate::encoding::read_text_file(right_path)?;

    let mut res = merge_three_way(&base_doc.text, &left_doc.text, &right_doc.text);
    res.base_line_ending = base_doc.profile.line_ending;
    Ok(res)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn test_merge_identical_files() {
        let base = "line1\nline2\n";
        let res = merge_three_way(base, base, base);
        assert_eq!(res.conflict_count, 0);
        assert_eq!(res.regions.len(), 1);
        assert_eq!(res.regions[0].resolution, MergeResolution::Unchanged);
    }

    #[test]
    fn test_merge_left_only_change() {
        let base = "line1\nline2\nline3\n";
        let left = "line1\nmodified_left\nline3\n";
        let right = "line1\nline2\nline3\n";
        let res = merge_three_way(base, left, right);
        assert_eq!(res.conflict_count, 0);
        assert_eq!(res.regions.iter().any(|r| r.resolution == MergeResolution::TakeLeft), true);
    }

    #[test]
    fn test_merge_right_only_change() {
        let base = "line1\nline2\nline3\n";
        let left = "line1\nline2\nline3\n";
        let right = "line1\nmodified_right\nline3\n";
        let res = merge_three_way(base, left, right);
        assert_eq!(res.conflict_count, 0);
        assert_eq!(res.regions.iter().any(|r| r.resolution == MergeResolution::TakeRight), true);
    }

    #[test]
    fn test_merge_non_conflicting_changes() {
        let base = "line1\nline2\nline3\nline4\n";
        let left = "line1\nchange_left\nline3\nline4\n";
        let right = "line1\nline2\nline3\nchange_right\n";
        let res = merge_three_way(base, left, right);
        assert_eq!(res.conflict_count, 0);
    }

    #[test]
    fn test_merge_both_identical_changes() {
        let base = "line1\nline2\nline3\n";
        let left = "line1\nshared_change\nline3\n";
        let right = "line1\nshared_change\nline3\n";
        let res = merge_three_way(base, left, right);
        assert_eq!(res.conflict_count, 0);
        assert_eq!(res.regions.iter().any(|r| r.resolution == MergeResolution::BothIdentical), true);
    }

    #[test]
    fn test_merge_conflict() {
        let base = "line1\nline2\nline3\n";
        let left = "line1\nconflict_left\nline3\n";
        let right = "line1\nconflict_right\nline3\n";
        let res = merge_three_way(base, left, right);
        assert_eq!(res.conflict_count, 1);
        assert_eq!(res.regions.iter().any(|r| r.resolution == MergeResolution::Conflict), true);
        assert!(res.merged_text.contains("<<<<<<< LOCAL"));
        assert!(res.merged_text.contains("======="));
        assert!(res.merged_text.contains(">>>>>>> REMOTE"));
    }

    #[test]
    fn test_apply_conflict_choices() {
        let base = "line1\nline2\nline3\n";
        let left = "line1\nconflict_left\nline3\n";
        let right = "line1\nconflict_right\nline3\n";
        let res = merge_three_way(base, left, right);
        assert_eq!(res.conflict_count, 1);

        let conflict_region = res.regions.iter().find(|r| r.resolution == MergeResolution::Conflict).unwrap();
        let region_id = conflict_region.id;

        // TakeLeft
        let res_left = apply_conflict_choice(&res, region_id, ConflictChoice::TakeLeft);
        assert_eq!(res_left.conflict_count, 0);
        assert!(res_left.merged_text.contains("conflict_left"));

        // TakeRight
        let res_right = apply_conflict_choice(&res, region_id, ConflictChoice::TakeRight);
        assert_eq!(res_right.conflict_count, 0);
        assert!(res_right.merged_text.contains("conflict_right"));

        // TakeBase
        let res_base = apply_conflict_choice(&res, region_id, ConflictChoice::TakeBase);
        assert_eq!(res_base.conflict_count, 0);
        assert!(res_base.merged_text.contains("line2"));

        // TakeBothLeftFirst
        let res_both = apply_conflict_choice(&res, region_id, ConflictChoice::TakeBothLeftFirst);
        assert_eq!(res_both.conflict_count, 0);
        assert!(res_both.merged_text.contains("conflict_left"));
        assert!(res_both.merged_text.contains("conflict_right"));
    }

    #[test]
    fn test_merge_files_tempfile() {
        let dir = tempdir().unwrap();
        let base_path = dir.path().join("base.txt");
        let left_path = dir.path().join("left.txt");
        let right_path = dir.path().join("right.txt");

        std::fs::write(&base_path, "base\n").unwrap();
        std::fs::write(&left_path, "left\n").unwrap();
        std::fs::write(&right_path, "right\n").unwrap();

        let res = merge_files(&base_path, &left_path, &right_path).unwrap();
        assert!(res.conflict_count > 0);
    }
}
