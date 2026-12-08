# Module: `comparepp-diff` (Milestone 4 Text Diff & 3-Way Merge Engine)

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
    ├── diff2way.rs   # 2-way Myers text diffing, intra-line UTF-8 inline spans, hunk copying
    └── merge3way.rs  # 3-way text merge engine (`MergeRegion`, `MergeResult`, `ConflictChoice`, `merge_three_way`, `merge_files`, `apply_conflict_choice`)
```

---

## 2. Main Submodules, DTOs & Functions

### 2.1 `lib.rs` & `encoding.rs` — Document Profiling & File Encoding
- **`profile_document(bytes: &[u8])`**: Inspects BOMs, line endings (`LF`, `CRLF`, `CR`), and content classification.
- **`save_text_file(path: &Path, content: &str, line_ending: LineEnding)`**: Persists text files with specified line endings.

### 2.2 `diff2way.rs` — 2-Way Myers Diff & Hunk Copying
- **`diff_text(left: &str, right: &str, options: &DiffOptions)`**: Computes line-by-line diffs with optional whitespace, case, and EOL ignoring.
- **`copy_hunk(...)`**: Supports copying hunks between left and right document buffers.

### 2.3 `merge3way.rs` — Milestone 4 3-Way Merge Engine
- **`MergeRegion`**: Represents aligned base, local, and remote line spans, status (`Clean`, `Conflict`), and conflict resolution states (`Unresolved`, `ChooseLocal`, `ChooseRemote`, `Manual(String)`).
- **`MergeResult`**: Contains the full list of `MergeRegion`s and conflict counts.
- **`ConflictChoice`**: `Local`, `Remote`, `Manual(String)`.
- **`merge_three_way(base: &str, local: &str, remote: &str) -> Result<MergeResult>`**: Aligns lines against base text, detecting non-conflicting edits, identical concurrent changes, and overlapping conflicts.
- **`merge_files(base_path: &Path, local_path: &Path, remote_path: &Path) -> Result<MergeResult>`**: Reads files from paths and performs 3-way merge.
- **`apply_conflict_choice(result: &MergeResult, conflict_index: usize, choice: ConflictChoice) -> Result<MergeResult>`**: Pure function producing an updated immutable `MergeResult` with the chosen resolution.

---

## 3. Unit Test Coverage (19 Tests)
`comparepp-diff` includes 19 comprehensive unit tests across `diff2way.rs`, `encoding.rs`, and `merge3way.rs`:
1. `tests::default_diff_options_are_strict`
2. `tests::profile_document_detects_text_and_crlf`
3. `tests::test_diff_empty_files`
4. `tests::test_diff_identical_files`
5. `tests::test_copy_hunk_left_to_right_and_right_to_left`
6. `tests::test_diff_insert_delete_replace`
7. `tests::test_diff_options_ignore_whitespace_case`
8. `tests::test_utf16_le_bom_decoding`
9. `tests::three_way_truth_table_handles_all_five_cases`
10. `tests::test_utf8_emoji_inline_highlighting_no_panics`
11. `tests::test_save_text_file_crlf_lf`
12. `merge3way::tests::test_merge_identical_files`
13. `merge3way::tests::test_merge_left_only_change`
14. `merge3way::tests::test_merge_right_only_change`
15. `merge3way::tests::test_merge_both_identical_changes`
16. `merge3way::tests::test_merge_non_conflicting_changes`
17. `merge3way::tests::test_merge_conflict`
18. `merge3way::tests::test_merge_apply_conflict_choices`
19. `merge3way::tests::test_merge_files_tempfile`
