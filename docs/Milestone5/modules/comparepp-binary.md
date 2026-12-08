# Module: `comparepp-binary` (Milestone 5 Binary & Hex Engine with Sliding-Window Resync)

- **Path:** `crates/comparepp-binary/`
- **Crate Type:** Pure Rust library (`rlib`)
- **Dependencies:** `comparepp-core`, `serde`, `tempfile`

---

## 1. Module Structure

```text
crates/comparepp-binary/
├── Cargo.toml
└── src/
    ├── lib.rs        # Paged binary DTOs, multi-type endian byte inspector, window differ, page clamping
    ├── reader.rs     # Windowed file reader (`read_binary_page`) & streaming 64KB diff scanner (`scan_binary_diff_map`)
    ├── patch.rs      # Atomic byte range patcher (`copy_byte_range`) via sibling temp file replacement
    └── resync.rs     # Sliding-window resyncing binary diff (`ResyncDiffOp`, `resync_binary_diff`)
```

---

## 2. Milestone 5 Additions (`resync.rs`)

- **`ResyncDiffOp`** (`#[serde(tag = "kind", rename_all = "camelCase")]`):
  - `Equal { left_offset: u64, right_offset: u64, length: usize }`
  - `Insert { right_offset: u64, length: usize }`
  - `Delete { left_offset: u64, length: usize }`
  - `Replace { left_offset: u64, right_offset: u64, left_len: usize, right_len: usize }`
- **`resync_binary_diff(left: &[u8], right: &[u8], window_size: usize, min_match: usize) -> Vec<ResyncDiffOp>`**: Scans ahead on mismatch within `window_size` to find matching runs of at least `min_match` bytes, correctly realigning shifted insertions and deletions.

---

## 3. Unit Test Coverage (14 Tests)
`comparepp-binary` includes 14 comprehensive unit tests across `reader.rs`, `patch.rs`, and `resync.rs` covering windowed reads, diff maps, atomic patching, and resyncing binary diffs (identical slices, inserted bytes, deleted bytes, and mid-buffer replacements).
