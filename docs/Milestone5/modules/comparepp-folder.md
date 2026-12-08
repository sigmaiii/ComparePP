# Module: `comparepp-folder` (Milestone 5 Folder Compare & Safe Sync Engine)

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

## 2. Milestone 5 Integration Status
`comparepp-folder` remains stable and fully integrated across Milestones 1–5, providing parallel directory scanning, selectable comparison rules, bottom-up status bubbling, and safe synchronization routing deletions to the OS Recycle Bin (`trash`).
