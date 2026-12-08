# Module: `comparepp-binary` (Milestone 6 Binary & Hex Engine with Sliding-Window Resync)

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

## 2. Milestone 6 Integration Status
`comparepp-binary` provides paged binary reading, 64KB diff map scanning, atomic byte patching, and sliding-window resynchronizing binary diffs (`resync.rs`), integrated into the desktop Hex Compare view with polished 8-byte column spacing.

---

## 3. Unit Test Coverage (14 Tests)
`comparepp-binary` includes 14 comprehensive unit tests across `reader.rs`, `patch.rs`, and `resync.rs` covering windowed reads, diff maps, atomic patching, and resyncing binary diffs.
