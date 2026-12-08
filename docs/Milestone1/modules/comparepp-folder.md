# Module: `comparepp-folder` (Milestone 1 Core Engine)

- **Path:** `crates/comparepp-folder/`
- **Crate Type:** Pure Rust library (`rlib`)
- **Dependencies:** `comparepp-core`, `serde`, `walkdir`, `rayon`, `globset`, `crc32fast`, `blake3`, `trash`

---

## 1. Module Structure

```text
crates/comparepp-folder/
├── Cargo.toml
└── src/
    ├── lib.rs        # Public re-exports, enums (`CompareRule`, `EntryStatus`), DTOs & status aggregation
    ├── scanner.rs    # Parallel directory traversal (`walkdir` + `rayon`) with glob filtering & cancellation
    ├── compare.rs    # Streaming file comparators (Metadata, CRC32, BLAKE3, BinaryByteByByte)
    └── sync.rs       # Dry-run Action Plan generator and safe execution (`trash`)
```

---

## 2. Main Submodules & DTOs

### 2.1 `lib.rs` — Domain Types & Aggregation
- **`CompareRule`**: `Metadata`, `Crc32`, `Blake3`, `BinaryByteByByte`.
- **`EntryStatus`**: `Identical`, `Different`, `LeftOnly`, `RightOnly`, `TypeMismatch`, `Error`.
- **`SideMetadata`**: `size: u64`, `modified_unix_secs: Option<i64>`, `is_dir: bool`.
- **`FolderEntry`**: `relativePath: String`, `status: EntryStatus`, `left: Option<SideMetadata>`, `right: Option<SideMetadata>`.
- **`FolderCompareSummary`**: Counts for `identical`, `different`, `leftOnly`, `rightOnly`, `typeMismatch`, `errors`.
- **`aggregate_directory_status(children: &[EntryStatus]) -> EntryStatus`**: Computes parent directory status using severity priority: `Error` > `TypeMismatch` > `Different` > mixed orphans (`LeftOnly` + `RightOnly` => `Different`) > single-side orphan > `Identical`.

### 2.2 `scanner.rs` — Parallel Traversal (`walkdir` + `rayon` + `globset`)
- **`FolderCompareOptions`**: Configures `rule`, `timestamp_tolerance_secs`, `include_globs`, `exclude_globs`, `case_sensitive`.
- **`FolderCompareResult`**: Contains `entries: Vec<FolderEntry>`, `summary: FolderCompareSummary`, `left_root: String`, `right_root: String`, `cancelled: bool`.
- **`ScanProgress`**: Reports scanned file counts and active path during traversal.
- **`compare_folders`**: Traverses both roots in parallel, matching relative paths with forward-slash normalization and checking `Arc<AtomicBool>` cancellation.

### 2.3 `compare.rs` — Streaming File Comparators
- **`compare_files`**: Compares two individual files using the selected `CompareRule`:
  - `Metadata`: Checks file size and modification time (within tolerance).
  - `Crc32` / `Blake3`: Streams 64 KB buffers via `BufReader` into hashing algorithms.
  - `BinaryByteByByte`: Fast size check followed by buffered byte comparisons, short-circuiting on the first differing byte.

### 2.4 `sync.rs` — Synchronization Planner & Execution
- **`SyncPreset`**: `UpdateLeftToRight`, `UpdateRightToLeft`, `MirrorLeftToRight`, `MirrorRightToLeft`.
- **`SyncActionKind`**: `CopyLeftToRight`, `CopyRightToLeft`, `OverwriteLeftToRight`, `OverwriteRightToLeft`, `DeleteLeft`, `DeleteRight`, `CreateDirLeft`, `CreateDirRight`.
- **`SyncPlan`**: `preset`, `actions: Vec<SyncAction>`, `total_bytes`.
- **`SyncExecutionReport`**: `succeeded: usize`, `failed: Vec<(String, String)>`.
- **`plan_sync`**: Generates a dry-run `SyncPlan` from comparison results.
- **`execute_sync`**: Executes actions against disk, routing deletions to the OS Trash when `use_trash` is true.

---

## 3. Unit Test Coverage (15 Tests)
`comparepp-folder` includes 15 robust unit tests covering:
1. `empty_or_all_identical_children_produce_identical`
2. `error_and_type_mismatch_bubble_up_with_priority`
3. `orphans_on_both_sides_mark_parent_as_different`
4. `validate_root_path_rejects_empty_path`
5. `compare_binary_byte_by_byte_different_content`
6. `compare_binary_byte_by_byte_identical_files`
7. `compare_blake3_identical_files`
8. `compare_blake3_different_content`
9. `compare_metadata_different_size`
10. `cancellation_returns_error`
11. `compare_binary_byte_by_byte_short_circuits_on_size_mismatch`
12. `compare_crc32_different_content`
13. `compare_crc32_identical_files`
14. `mirror_left_to_right_copies_overwrites_and_deletes_orphans`
15. `compare_metadata_identical_files`
