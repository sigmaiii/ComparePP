//! `comparepp-diff` owns 2-way aligned text diffing, intra-line highlighting,
//! and 3-way merge resolution (full diff algorithms implemented in Milestones 2 & 4).

pub mod encoding;
pub mod diff2way;
pub mod merge3way;

pub use encoding::{
    decode_bytes, normalize_line_endings, read_text_file, save_text_file, DecodedDocument,
};
pub use diff2way::{
    copy_hunk, diff_files, diff_text, normalize_anchors, CopyDirection, DiffHunk, InlineSpan, TextDiffResult,
};
pub use merge3way::{
    apply_conflict_choice, merge_files, merge_three_way, ConflictChoice, MergeRegion, MergeResult,
};

use comparepp_core::{detect_content_kind, detect_line_ending, ContentKind, LineEnding};
use serde::{Deserialize, Serialize};

/// A user-pinned alignment anchor pairing a Left line with a Right line.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlignmentAnchor {
    pub left_line: usize,
    pub right_line: usize,
}

/// Quick metadata profile computed before opening a file in Text Compare.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentProfile {
    pub content_kind: ContentKind,
    pub line_ending: LineEnding,
}

/// Inspects leading file bytes to classify whether a file is text and record its EOL style.
pub fn profile_document(sample: &[u8]) -> DocumentProfile {
    DocumentProfile {
        content_kind: detect_content_kind(sample),
        line_ending: detect_line_ending(sample),
    }
}

/// Classification of a contiguous diff hunk between Left and Right files.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum DiffHunkKind {
    Equal,
    Insert,
    Delete,
    Replace,
}

/// Configuration options controlling text comparison sensitivity.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct TextDiffOptions {
    pub ignore_whitespace: bool,
    pub ignore_line_endings: bool,
    pub ignore_case: bool,
    #[serde(default)]
    pub anchors: Vec<AlignmentAnchor>,
    #[serde(default)]
    pub preserve_trailing_empty_line: bool,
}

/// A single aligned visual row rendered across the synchronized Left and Right panes.
///
/// When a line exists on only one side, the opposite side carries `None` so the UI
/// renders a phantom spacer row keeping matching lines horizontally aligned.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlignedRow {
    pub kind: DiffHunkKind,
    pub left_line_number: Option<usize>,
    pub right_line_number: Option<usize>,
    pub left_text: Option<String>,
    pub right_text: Option<String>,
    #[serde(default)]
    pub left_inline: Vec<InlineSpan>,
    #[serde(default)]
    pub right_inline: Vec<InlineSpan>,
    #[serde(default)]
    pub is_anchor: bool,
}

/// Result of resolving a single region during a 3-way merge (`Base`, `Left`, `Right`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MergeResolution {
    Unchanged,
    TakeLeft,
    TakeRight,
    BothIdentical,
    Conflict,
}

/// Pure 3-way equality resolver for a single aligned chunk or line.
pub fn resolve_three_way_chunk(base: &str, left: &str, right: &str) -> MergeResolution {
    if left == right {
        if left == base {
            MergeResolution::Unchanged
        } else {
            MergeResolution::BothIdentical
        }
    } else if left == base {
        MergeResolution::TakeRight
    } else if right == base {
        MergeResolution::TakeLeft
    } else {
        MergeResolution::Conflict
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn three_way_truth_table_handles_all_five_cases() {
        assert_eq!(resolve_three_way_chunk("a", "a", "a"), MergeResolution::Unchanged);
        assert_eq!(resolve_three_way_chunk("a", "b", "b"), MergeResolution::BothIdentical);
        assert_eq!(resolve_three_way_chunk("a", "b", "a"), MergeResolution::TakeLeft);
        assert_eq!(resolve_three_way_chunk("a", "a", "c"), MergeResolution::TakeRight);
        assert_eq!(resolve_three_way_chunk("a", "b", "c"), MergeResolution::Conflict);
    }

    #[test]
    fn default_diff_options_are_strict() {
        let opts = TextDiffOptions::default();
        assert!(!opts.ignore_whitespace);
        assert!(!opts.ignore_line_endings);
        assert!(!opts.ignore_case);
    }

    #[test]
    fn profile_document_detects_text_and_crlf() {
        let profile = profile_document(b"line1\r\nline2\r\n");
        assert_eq!(profile.content_kind, ContentKind::Text);
        assert_eq!(profile.line_ending, LineEnding::Crlf);
    }

    #[test]
    fn test_diff_empty_files() {
        let res = diff_text("", "", &TextDiffOptions::default());
        assert!(res.rows.is_empty());
        assert_eq!(res.equal_lines, 0);
    }

    #[test]
    fn test_diff_identical_files() {
        let text = "line1\nline2\n";
        let res = diff_text(text, text, &TextDiffOptions::default());
        assert_eq!(res.equal_lines, 2);
        assert_eq!(res.changed_hunks, 0);
    }

    #[test]
    fn test_diff_insert_delete_replace() {
        let left = "line1\nline_to_delete\nreplace_me\n";
        let right = "line1\ninserted_line\nreplace_you\n";
        let res = diff_text(left, right, &TextDiffOptions::default());
        assert!(!res.rows.is_empty());
        assert!(res.changed_hunks > 0);
    }

    #[test]
    fn test_utf8_emoji_inline_highlighting_no_panics() {
        let left = "Hello 🦀 World";
        let right = "Hello 🚀 World";
        let res = diff_text(left, right, &TextDiffOptions::default());
        assert_eq!(res.rows.len(), 1);
        assert_eq!(res.rows[0].kind, DiffHunkKind::Replace);
    }

    #[test]
    fn test_diff_options_ignore_whitespace_case() {
        let left = "  Hello World  \n";
        let right = "hello world\n";
        let opts = TextDiffOptions {
            ignore_whitespace: true,
            ignore_case: true,
            ignore_line_endings: true,
            ..Default::default()
        };
        let res = diff_text(left, right, &opts);
        assert_eq!(res.equal_lines, 1);
        assert_eq!(res.changed_hunks, 0);
    }

    #[test]
    fn test_utf16_le_bom_decoding() {
        let mut bytes = vec![0xFF, 0xFE];
        for ch in "Hello".encode_utf16() {
            bytes.extend_from_slice(&ch.to_le_bytes());
        }
        let doc = decode_bytes(&bytes);
        assert_eq!(doc.text, "Hello");
        assert!(doc.encoding.to_lowercase().contains("utf-16"));
    }

    #[test]
    fn test_copy_hunk_left_to_right_and_right_to_left() {
        let left = "line1\noriginal_left\n";
        let right = "line1\noriginal_right\n";
        let opts = TextDiffOptions::default();

        let (_new_l, new_r) = copy_hunk(left, right, 1, CopyDirection::LeftToRight, &opts);
        assert_eq!(new_r, left);

        let (new_l2, _new_r2) = copy_hunk(left, right, 1, CopyDirection::RightToLeft, &opts);
        assert_eq!(new_l2, right);
    }

    #[test]
    fn test_save_text_file_crlf_lf() {
        let dir = tempdir().unwrap();
        let file_path = dir.path().join("test.txt");

        save_text_file(&file_path, "line1\nline2\n", LineEnding::Crlf).unwrap();
        let doc = read_text_file(&file_path).unwrap();
        assert_eq!(doc.profile.line_ending, LineEnding::Crlf);

        save_text_file(&file_path, "line1\r\nline2\r\n", LineEnding::Lf).unwrap();
        let doc2 = read_text_file(&file_path).unwrap();
        assert_eq!(doc2.profile.line_ending, LineEnding::Lf);
    }

    #[test]
    fn test_anchored_diff_forces_alignment_and_restarts_matching() {
        let left = "one\ntwo\nthree\n";
        let right = "zero\none\ntwo\nthree\n";
        let opts = TextDiffOptions {
            anchors: vec![AlignmentAnchor { left_line: 1, right_line: 2 }],
            ..Default::default()
        };
        let res = diff_text(left, right, &opts);

        let anchor_row = res.rows.iter().find(|r| r.is_anchor).expect("anchor row");
        assert_eq!(anchor_row.left_line_number, Some(1));
        assert_eq!(anchor_row.right_line_number, Some(2));
        assert_eq!(anchor_row.kind, DiffHunkKind::Equal);
        assert_eq!(anchor_row.left_text.as_deref(), Some("one"));

        assert_eq!(res.rows[0].kind, DiffHunkKind::Insert);
        assert_eq!(res.rows[0].right_text.as_deref(), Some("zero"));

        let last = res.rows.last().unwrap();
        assert_eq!(last.kind, DiffHunkKind::Equal);
        assert_eq!(last.left_text.as_deref(), Some("three"));
        assert!(!last.is_anchor);
    }

    #[test]
    fn test_anchored_diff_multiple_segments() {
        let left = "A\nB\nC\nD\nE\n";
        let right = "Q\nA\nR\nC\nS\nE\n";
        let opts = TextDiffOptions {
            anchors: vec![
                AlignmentAnchor { left_line: 1, right_line: 2 },
                AlignmentAnchor { left_line: 3, right_line: 4 },
            ],
            ..Default::default()
        };
        let res = diff_text(left, right, &opts);

        let anchors: Vec<_> = res.rows.iter().filter(|r| r.is_anchor).collect();
        assert_eq!(anchors.len(), 2);
        assert_eq!(anchors[0].left_line_number, Some(1));
        assert_eq!(anchors[0].right_line_number, Some(2));
        assert_eq!(anchors[1].left_line_number, Some(3));
        assert_eq!(anchors[1].right_line_number, Some(4));

        let mid_idx = res
            .rows
            .iter()
            .position(|r| r.is_anchor && r.left_line_number == Some(3))
            .expect("second anchor");
        let middle = &res.rows[mid_idx - 1];
        assert_eq!(middle.kind, DiffHunkKind::Replace);
        assert_eq!(middle.left_text.as_deref(), Some("B"));
        assert_eq!(middle.right_text.as_deref(), Some("R"));

        let last = res.rows.last().unwrap();
        assert_eq!(last.kind, DiffHunkKind::Equal);
        assert_eq!(last.left_text.as_deref(), Some("E"));
    }

    #[test]
    fn test_normalize_anchors_filters_invalid_and_crossing() {
        let anchors = vec![
            AlignmentAnchor { left_line: 0, right_line: 1 },
            AlignmentAnchor { left_line: 1, right_line: 0 },
            AlignmentAnchor { left_line: 1, right_line: 1 },
            AlignmentAnchor { left_line: 2, right_line: 2 },
            AlignmentAnchor { left_line: 3, right_line: 1 },
            AlignmentAnchor { left_line: 30, right_line: 1 },
            AlignmentAnchor { left_line: 5, right_line: 5 },
        ];

        let normalized = normalize_anchors(&anchors, 3, 3);
        assert_eq!(
            normalized,
            vec![
                AlignmentAnchor { left_line: 1, right_line: 1 },
                AlignmentAnchor { left_line: 2, right_line: 2 },
            ]
        );
    }

    #[test]
    fn test_preserve_trailing_empty_line_for_live_editor() {
        let text = "a\n";

        let default_res = diff_text(text, text, &TextDiffOptions::default());
        assert_eq!(default_res.equal_lines, 1);

        let opts = TextDiffOptions {
            preserve_trailing_empty_line: true,
            ..Default::default()
        };
        let preserved = diff_text(text, text, &opts);
        assert_eq!(preserved.equal_lines, 2);
        assert_eq!(preserved.rows.len(), 2);
        assert_eq!(preserved.rows.last().unwrap().left_text.as_deref(), Some(""));

        let added_newline = diff_text("a", "a\n", &opts);
        assert_eq!(added_newline.rows.len(), 2);
        assert_eq!(added_newline.rows[0].kind, DiffHunkKind::Equal);
        assert_eq!(added_newline.rows[1].kind, DiffHunkKind::Insert);
    }

    #[test]
    fn test_copy_hunk_with_anchors() {
        let left = "A\nB\nC\n";
        let right = "Q\nA\nR\nC\n";
        let opts = TextDiffOptions {
            anchors: vec![
                AlignmentAnchor { left_line: 1, right_line: 2 },
                AlignmentAnchor { left_line: 3, right_line: 4 },
            ],
            preserve_trailing_empty_line: true,
            ..Default::default()
        };

        let res = diff_text(left, right, &opts);
        let replace_hunk = res
            .hunks
            .iter()
            .find(|h| h.kind == DiffHunkKind::Replace)
            .expect("expected a replace hunk");

        let (new_left, new_right) =
            copy_hunk(left, right, replace_hunk.id, CopyDirection::LeftToRight, &opts);
        assert_eq!(new_left, left);
        assert_eq!(new_right, "Q\nA\nB\nC\n");
    }
}
