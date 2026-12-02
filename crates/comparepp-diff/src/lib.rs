//! `comparepp-diff` owns 2-way aligned text diffing, intra-line highlighting,
//! and 3-way merge resolution (full diff algorithms implemented in Milestones 2 & 4).
//!
//! In Milestone 0, this crate defines the serialized alignment contracts shared with
//! the React CodeMirror frontend.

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
#[serde(rename_all = "camelCase")]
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
///
/// This captures the core truth table behind 3-way merging:
/// - If Left == Right, both sides agree (whether unchanged or identically modified).
/// - If Left == Base, only Right changed → take Right.
/// - If Right == Base, only Left changed → take Left.
/// - Otherwise, both sides diverged from Base differently → Conflict.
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
}
