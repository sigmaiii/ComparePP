# Module: `comparepp-diff` (Milestone 7 Anchored Text Diff & Live-Editor Line Handling)

- **Path:** `crates/comparepp-diff/`
- **Crate Type:** Pure Rust library (`rlib`)
- **Dependencies:** `comparepp-core`, `serde`, `similar`, `encoding_rs`

---

## 1. Module Structure

```text
crates/comparepp-diff/
├── Cargo.toml
└── src/
    ├── lib.rs        # AlignmentAnchor, TextDiffOptions (+anchors, +preserve_trailing_empty_line), AlignedRow (+is_anchor), unit tests
    ├── encoding.rs   # BOM detection, character decoding (`encoding_rs`), line normalization, file saving
    ├── diff2way.rs   # normalize_anchors, segmented diff_segment, anchored diff_text, UTF-8 inline spans, anchor-aware copy_hunk
    └── merge3way.rs  # 3-way text merge engine
```

---

## 2. Milestone 7 Engine Enhancements

### 2.1 Manual Alignment Anchors (`AlignmentAnchor` & `normalize_anchors`)
- Added `AlignmentAnchor { pub left_line: usize, pub right_line: usize }` (`#[serde(rename_all = "camelCase")]`), using 1-based line numbers matching UI editor gutters.
- Added `#[serde(default)] pub anchors: Vec<AlignmentAnchor>` to `TextDiffOptions` and `#[serde(default)] pub is_anchor: bool` to `AlignedRow` — preserving full backward compatibility for existing callers and JSON payloads.
- `normalize_anchors(anchors, left_len, right_len)` filters out zero/out-of-bounds line numbers, sorts by `(left_line, right_line)`, and keeps strictly monotonic non-crossing pairs (`a.left_line > prev.left_line && a.right_line > prev.right_line`).

### 2.2 Segmented Anchored Diffing (`diff_segment` + `diff_text`)
- `diff_text` partitions `(left_lines, right_lines)` across each normalized anchor `(L, R)`:
  1. Diffs the slice `prev_l..(L - 1)` vs `prev_r..(R - 1)` with `similar::TextDiff::from_slices`, emitting rows with accurate original 1-based line numbers and `is_anchor: false`.
  2. Emits a pinned row (`is_anchor: true`) directly pairing `L` and `R`: `DiffHunkKind::Equal` if transformed keys match, or `DiffHunkKind::Replace` with `compute_inline_spans` if they differ.
  3. Restarts standard diff matching cleanly on the next segment (`L..` vs `R..`).

### 2.3 Trailing Empty Line Preservation (`preserve_trailing_empty_line`)
- Added `#[serde(default)] pub preserve_trailing_empty_line: bool` to `TextDiffOptions`.
- When `false` (default, used by CLI and existing file tests), `split_lines` retains `text.lines()` behavior.
- When `true` (used by live CodeMirror 6 editors), `split_lines` normalizes `\r\n`/`\r` to `\n` and splits on `'\n'` so pressing `Enter` at EOF produces a real trailing empty line matching CodeMirror's `doc.lines` 1:1.
- Updated `copy_hunk` so reconstructing text with `preserve_trailing_empty_line: true` never double-appends a trailing newline.

### 2.4 Unit Tests Added (`src/lib.rs`)
- `test_anchored_diff_forces_alignment_and_restarts_matching`
- `test_anchored_diff_multiple_segments`
- `test_normalize_anchors_filters_invalid_and_crossing`
- `test_preserve_trailing_empty_line_for_live_editor`
- `test_copy_hunk_with_anchors`
