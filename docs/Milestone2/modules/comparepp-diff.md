# Module: `comparepp-diff` (Milestone 2 Core Text Engine)

- **Path:** `crates/comparepp-diff/`
- **Crate Type:** Pure Rust library (`rlib`)
- **Dependencies:** `comparepp-core`, `serde`, `similar`, `encoding_rs`

---

## 1. Module Structure

```text
crates/comparepp-diff/
├── Cargo.toml
└── src/
    ├── lib.rs        # Public re-exports, document profiles, diff options, aligned rows, 3-way resolver
    ├── encoding.rs   # BOM detection, character decoding (`encoding_rs`), line normalization, file saving
    └── diff2way.rs   # 2-way Myers text diffing, intra-line UTF-8 inline spans, hunk copying
```

---

## 2. Main Submodules, DTOs & Functions

### 2.1 `lib.rs` — Profiles, Options & 3-Way Resolver
- **`DocumentProfile`**: `content_kind: ContentKind`, `line_ending: LineEnding`.
- **`profile_document(sample: &[u8]) -> DocumentProfile`**: Sniffs leading bytes for content kind and line ending.
- **`DiffHunkKind`**: `Equal`, `Insert`, `Delete`, `Replace`.
- **`TextDiffOptions`**: `ignore_whitespace: bool`, `ignore_line_endings: bool`, `ignore_case: bool`.
- **`AlignedRow`**: `kind`, `left_line_number`, `right_line_number`, `left_text`, `right_text`, `left_inline`, `right_inline`.
- **`MergeResolution`**: `Unchanged`, `TakeLeft`, `TakeRight`, `BothIdentical`, `Conflict`.
- **`resolve_three_way_chunk(base: &str, left: &str, right: &str) -> MergeResolution`**: Pure 3-way merge truth table resolver.

### 2.2 `encoding.rs` — Encodings, BOMs & File I/O
- **`DecodedDocument`**: `text: String`, `encoding: String`, `profile: DocumentProfile`.
- **`decode_bytes(bytes: &[u8]) -> DecodedDocument`**: Detects BOMs via `encoding_rs::Encoding::for_bom`, decodes payload (UTF-8 with Windows-1252 fallback).
- **`read_text_file(path: &Path) -> Result<DecodedDocument>`**: Reads file bytes and decodes into a `DecodedDocument`.
- **`normalize_line_endings(text: &str, target: LineEnding) -> String`**: Normalizes line endings to CRLF, LF, or CR.
- **`save_text_file(path: &Path, content: &str, line_ending: LineEnding) -> Result<()>`**: Saves text to disk with EOL normalization.

### 2.3 `diff2way.rs` — 2-Way Myers Diff, Inline Spans & Hunk Copying
- **`InlineSpan`**: `start: usize`, `end: usize`, `changed: bool`.
- **`DiffHunk`**: `id: usize`, `kind: DiffHunkKind`, `start_row: usize`, `end_row: usize`.
- **`CopyDirection`**: `LeftToRight`, `RightToLeft`.
- **`TextDiffResult`**: `rows: Vec<AlignedRow>`, `hunks: Vec<DiffHunk>`, `left_profile`, `right_profile`, `left_encoding`, `right_encoding`, `equal_lines`, `changed_hunks`.
- **`diff_text(left: &str, right: &str, options: &TextDiffOptions) -> TextDiffResult`**: Computes 2-way Myers diff using `similar`.
- **`diff_files(left_path: &Path, right_path: &Path, options: &TextDiffOptions) -> Result<TextDiffResult>`**: Reads both files and computes diff result.
- **`copy_hunk(left: &str, right: &str, hunk_id: usize, direction: CopyDirection, options: &TextDiffOptions) -> (String, String)`**: Copies a diff hunk across panes and reconstructs EOL-preserved strings.

---

## 3. Unit Test Coverage (11 Tests)
`comparepp-diff` includes 11 robust unit tests:
1. `three_way_truth_table_handles_all_five_cases`
2. `default_diff_options_are_strict`
3. `profile_document_detects_text_and_crlf`
4. `test_diff_empty_files`
5. `test_diff_identical_files`
6. `test_diff_insert_delete_replace`
7. `test_utf8_emoji_inline_highlighting_no_panics`
8. `test_diff_options_ignore_whitespace_case`
9. `test_utf16_le_bom_decoding`
10. `test_copy_hunk_left_to_right_and_right_to_left`
11. `test_save_text_file_crlf_lf`
