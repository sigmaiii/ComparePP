//! `comparepp-diff` owns 2-way aligned text diffing, intra-line highlighting,
//! and 3-way merge resolution (full diff algorithms implemented in Milestones 2 & 4).

pub mod encoding;
pub mod diff2way;
pub mod merge3way;

pub use encoding::{
    decode_bytes, normalize_line_endings, read_text_file, save_text_file, DecodedDocument,
};
pub use diff2way::{
    copy_hunk, diff_files, diff_text, CopyDirection, DiffHunk, InlineSpan, TextDiffResult,
};
pub use merge3way::{
    apply_conflict_choice, merge_files, merge_three_way, ConflictChoice, MergeRegion, MergeResult,
};

use comparepp_core::{detect_content_kind, detect_line_ending, ContentKind, LineEnding};
use serde::{Deserialize, Serialize};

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
}
