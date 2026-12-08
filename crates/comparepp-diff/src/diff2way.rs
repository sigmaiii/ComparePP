use std::path::Path;
use serde::{Deserialize, Serialize};
use comparepp_core::{LineEnding, Result};
use crate::{AlignedRow, DiffHunkKind, DocumentProfile, TextDiffOptions};

/// Represents an inline character span within a line for syntax/diff highlighting.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InlineSpan {
    pub start: usize,
    pub end: usize,
    pub changed: bool,
}

/// Represents a contiguous difference hunk between Left and Right files.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiffHunk {
    pub id: usize,
    pub kind: DiffHunkKind,
    pub start_row: usize,
    pub end_row: usize,
}

/// Direction for copying a diff hunk between panes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CopyDirection {
    LeftToRight,
    RightToLeft,
}

/// Complete result of a 2-way text comparison.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TextDiffResult {
    pub rows: Vec<AlignedRow>,
    pub hunks: Vec<DiffHunk>,
    pub left_profile: DocumentProfile,
    pub right_profile: DocumentProfile,
    pub left_encoding: String,
    pub right_encoding: String,
    pub equal_lines: usize,
    pub changed_hunks: usize,
}

/// Splits text into lines safely.
fn split_lines(text: &str) -> Vec<String> {
    if text.is_empty() {
        return vec![];
    }
    text.lines().map(String::from).collect()
}

/// Transforms a line for comparison based on diff options.
fn transform_line(line: &str, options: &TextDiffOptions) -> String {
    let mut s = line.to_string();
    if options.ignore_whitespace {
        s = s.trim().to_string();
    }
    if options.ignore_case {
        s = s.to_lowercase();
    }
    s
}

/// Computes character-level inline diff spans between two lines (safe on multi-byte UTF-8).
fn compute_inline_spans(left_line: &str, right_line: &str) -> (Vec<InlineSpan>, Vec<InlineSpan>) {
    let char_diff = similar::TextDiff::from_chars(left_line, right_line);
    let mut left_spans = Vec::new();
    let mut right_spans = Vec::new();

    for op in char_diff.ops() {
        match op {
            similar::DiffOp::Equal { old_index, new_index, len } => {
                let len = *len;
                let old_index = *old_index;
                let new_index = *new_index;
                if len > 0 {
                    left_spans.push(InlineSpan {
                        start: old_index,
                        end: old_index + len,
                        changed: false,
                    });
                    right_spans.push(InlineSpan {
                        start: new_index,
                        end: new_index + len,
                        changed: false,
                    });
                }
            }
            similar::DiffOp::Delete { old_index, old_len, .. } => {
                let old_index = *old_index;
                let old_len = *old_len;
                if old_len > 0 {
                    left_spans.push(InlineSpan {
                        start: old_index,
                        end: old_index + old_len,
                        changed: true,
                    });
                }
            }
            similar::DiffOp::Insert { new_index, new_len, .. } => {
                let new_index = *new_index;
                let new_len = *new_len;
                if new_len > 0 {
                    right_spans.push(InlineSpan {
                        start: new_index,
                        end: new_index + new_len,
                        changed: true,
                    });
                }
            }
            similar::DiffOp::Replace { old_index, old_len, new_index, new_len } => {
                let old_index = *old_index;
                let old_len = *old_len;
                let new_index = *new_index;
                let new_len = *new_len;
                if old_len > 0 {
                    left_spans.push(InlineSpan {
                        start: old_index,
                        end: old_index + old_len,
                        changed: true,
                    });
                }
                if new_len > 0 {
                    right_spans.push(InlineSpan {
                        start: new_index,
                        end: new_index + new_len,
                        changed: true,
                    });
                }
            }
        }
    }

    (merge_spans(left_spans), merge_spans(right_spans))
}

/// Merges overlapping or adjacent spans with the same changed status.
fn merge_spans(mut spans: Vec<InlineSpan>) -> Vec<InlineSpan> {
    if spans.is_empty() {
        return spans;
    }
    spans.sort_by_key(|s| s.start);
    let mut merged = Vec::new();
    let mut current = spans[0];
    for next in spans.into_iter().skip(1) {
        if next.start <= current.end && next.changed == current.changed {
            current.end = current.end.max(next.end);
        } else {
            merged.push(current);
            current = next;
        }
    }
    merged.push(current);
    merged
}

/// Performs a 2-way text diff between left and right strings given options.
pub fn diff_text(left: &str, right: &str, options: &TextDiffOptions) -> TextDiffResult {
    let left_lines = split_lines(left);
    let right_lines = split_lines(right);

    let left_keys: Vec<String> = left_lines.iter().map(|l| transform_line(l, options)).collect();
    let right_keys: Vec<String> = right_lines.iter().map(|l| transform_line(l, options)).collect();

    let left_refs: Vec<&str> = left_keys.iter().map(|s| s.as_str()).collect();
    let right_refs: Vec<&str> = right_keys.iter().map(|s| s.as_str()).collect();

    let diff = similar::TextDiff::from_slices(&left_refs, &right_refs);

    let mut rows = Vec::new();
    let mut hunks = Vec::new();
    let mut equal_lines = 0;
    let mut changed_hunks = 0;

    let mut current_hunk_start_row = 0;
    let mut current_hunk_kind: Option<DiffHunkKind> = None;

    let push_row = |row: AlignedRow, kind: DiffHunkKind, rows: &mut Vec<AlignedRow>, hunks: &mut Vec<DiffHunk>, changed_hunks: &mut usize, current_hunk_start_row: &mut usize, current_hunk_kind: &mut Option<DiffHunkKind>| {
        let row_idx = rows.len();
        if let Some(k) = *current_hunk_kind {
            if k != kind {
                let hunk_id = hunks.len();
                hunks.push(DiffHunk {
                    id: hunk_id,
                    kind: k,
                    start_row: *current_hunk_start_row,
                    end_row: row_idx - 1,
                });
                if k != DiffHunkKind::Equal {
                    *changed_hunks += 1;
                }
                *current_hunk_start_row = row_idx;
                *current_hunk_kind = Some(kind);
            }
        } else {
            *current_hunk_kind = Some(kind);
            *current_hunk_start_row = row_idx;
        }
        rows.push(row);
    };

    for op in diff.ops() {
        match op {
            similar::DiffOp::Equal { old_index, new_index, len } => {
                let old_index = *old_index;
                let new_index = *new_index;
                let len = *len;
                for k in 0..len {
                    let li = old_index + k;
                    let ri = new_index + k;
                    let row = AlignedRow {
                        kind: DiffHunkKind::Equal,
                        left_line_number: Some(li + 1),
                        right_line_number: Some(ri + 1),
                        left_text: Some(left_lines[li].clone()),
                        right_text: Some(right_lines[ri].clone()),
                        left_inline: vec![],
                        right_inline: vec![],
                    };
                    equal_lines += 1;
                    push_row(row, DiffHunkKind::Equal, &mut rows, &mut hunks, &mut changed_hunks, &mut current_hunk_start_row, &mut current_hunk_kind);
                }
            }
            similar::DiffOp::Delete { old_index, old_len, .. } => {
                let old_index = *old_index;
                let old_len = *old_len;
                for k in 0..old_len {
                    let li = old_index + k;
                    let row = AlignedRow {
                        kind: DiffHunkKind::Delete,
                        left_line_number: Some(li + 1),
                        right_line_number: None,
                        left_text: Some(left_lines[li].clone()),
                        right_text: None,
                        left_inline: vec![],
                        right_inline: vec![],
                    };
                    push_row(row, DiffHunkKind::Delete, &mut rows, &mut hunks, &mut changed_hunks, &mut current_hunk_start_row, &mut current_hunk_kind);
                }
            }
            similar::DiffOp::Insert { new_index, new_len, .. } => {
                let new_index = *new_index;
                let new_len = *new_len;
                for k in 0..new_len {
                    let ri = new_index + k;
                    let row = AlignedRow {
                        kind: DiffHunkKind::Insert,
                        left_line_number: None,
                        right_line_number: Some(ri + 1),
                        left_text: None,
                        right_text: Some(right_lines[ri].clone()),
                        left_inline: vec![],
                        right_inline: vec![],
                    };
                    push_row(row, DiffHunkKind::Insert, &mut rows, &mut hunks, &mut changed_hunks, &mut current_hunk_start_row, &mut current_hunk_kind);
                }
            }
            similar::DiffOp::Replace { old_index, old_len, new_index, new_len } => {
                let old_index = *old_index;
                let old_len = *old_len;
                let new_index = *new_index;
                let new_len = *new_len;
                let max_len = old_len.max(new_len);
                for k in 0..max_len {
                    let li = if k < old_len { Some(old_index + k) } else { None };
                    let ri = if k < new_len { Some(new_index + k) } else { None };

                    let (left_text, right_text, left_inline, right_inline) = match (li, ri) {
                        (Some(l_idx), Some(r_idx)) => {
                            let l_txt = left_lines[l_idx].clone();
                            let r_txt = right_lines[r_idx].clone();
                            let (l_spans, r_spans) = compute_inline_spans(&l_txt, &r_txt);
                            (Some(l_txt), Some(r_txt), l_spans, r_spans)
                        }
                        (Some(l_idx), None) => {
                            (Some(left_lines[l_idx].clone()), None, vec![], vec![])
                        }
                        (None, Some(r_idx)) => {
                            (None, Some(right_lines[r_idx].clone()), vec![], vec![])
                        }
                        (None, None) => (None, None, vec![], vec![]),
                    };

                    let row = AlignedRow {
                        kind: DiffHunkKind::Replace,
                        left_line_number: li.map(|idx| idx + 1),
                        right_line_number: ri.map(|idx| idx + 1),
                        left_text,
                        right_text,
                        left_inline,
                        right_inline,
                    };
                    push_row(row, DiffHunkKind::Replace, &mut rows, &mut hunks, &mut changed_hunks, &mut current_hunk_start_row, &mut current_hunk_kind);
                }
            }
        }
    }

    if !rows.is_empty() {
        if let Some(k) = current_hunk_kind {
            let hunk_id = hunks.len();
            hunks.push(DiffHunk {
                id: hunk_id,
                kind: k,
                start_row: current_hunk_start_row,
                end_row: rows.len() - 1,
            });
            if k != DiffHunkKind::Equal {
                changed_hunks += 1;
            }
        }
    }

    let left_profile = DocumentProfile {
        content_kind: comparepp_core::ContentKind::Text,
        line_ending: comparepp_core::detect_line_ending(left.as_bytes()),
    };
    let right_profile = DocumentProfile {
        content_kind: comparepp_core::ContentKind::Text,
        line_ending: comparepp_core::detect_line_ending(right.as_bytes()),
    };

    TextDiffResult {
        rows,
        hunks,
        left_profile,
        right_profile,
        left_encoding: "utf-8".to_string(),
        right_encoding: "utf-8".to_string(),
        equal_lines,
        changed_hunks,
    }
}

/// Performs a 2-way text diff between two files on disk.
pub fn diff_files(left_path: &Path, right_path: &Path, options: &TextDiffOptions) -> Result<TextDiffResult> {
    let left_doc = crate::encoding::read_text_file(left_path)?;
    let right_doc = crate::encoding::read_text_file(right_path)?;

    let mut result = diff_text(&left_doc.text, &right_doc.text, options);
    result.left_profile = left_doc.profile;
    result.right_profile = right_doc.profile;
    result.left_encoding = left_doc.encoding;
    result.right_encoding = right_doc.encoding;

    Ok(result)
}

/// Copies a specific diff hunk from source to target side.
pub fn copy_hunk(left: &str, right: &str, hunk_id: usize, direction: CopyDirection, options: &TextDiffOptions) -> (String, String) {
    let mut result = diff_text(left, right, options);
    let hunk = match result.hunks.iter().find(|h| h.id == hunk_id) {
        Some(h) => *h,
        None => return (left.to_string(), right.to_string()),
    };

    for row_idx in hunk.start_row..=hunk.end_row {
        if row_idx < result.rows.len() {
            let row = &mut result.rows[row_idx];
            match direction {
                CopyDirection::LeftToRight => {
                    row.right_text = row.left_text.clone();
                    row.kind = DiffHunkKind::Equal;
                }
                CopyDirection::RightToLeft => {
                    row.left_text = row.right_text.clone();
                    row.kind = DiffHunkKind::Equal;
                }
            }
        }
    }

    let left_eol = comparepp_core::detect_line_ending(left.as_bytes());
    let right_eol = comparepp_core::detect_line_ending(right.as_bytes());

    let left_sep = match left_eol {
        LineEnding::Crlf => "\r\n",
        LineEnding::Cr => "\r",
        _ => "\n",
    };
    let right_sep = match right_eol {
        LineEnding::Crlf => "\r\n",
        LineEnding::Cr => "\r",
        _ => "\n",
    };

    let left_lines_reconstructed: Vec<String> = result.rows.iter().filter_map(|r| r.left_text.clone()).collect();
    let right_lines_reconstructed: Vec<String> = result.rows.iter().filter_map(|r| r.right_text.clone()).collect();

    let mut new_left = left_lines_reconstructed.join(left_sep);
    if (left.ends_with('\n') || left.ends_with('\r')) && !new_left.is_empty() && !new_left.ends_with('\n') && !new_left.ends_with('\r') {
        new_left.push_str(left_sep);
    }

    let mut new_right = right_lines_reconstructed.join(right_sep);
    if (right.ends_with('\n') || right.ends_with('\r')) && !new_right.is_empty() && !new_right.ends_with('\n') && !new_right.ends_with('\r') {
        new_right.push_str(right_sep);
    }

    (new_left, new_right)
}
