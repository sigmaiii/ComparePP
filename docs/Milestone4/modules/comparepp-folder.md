# Module: `comparepp-folder` (Carried over from Milestone 3)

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

## 2. Milestone 4 Integration Status
`comparepp-folder` is unchanged in Milestone 4. Its folder comparison and synchronization capabilities integrate seamlessly alongside text diffing, binary hex views, and 3-way merge tabs within the unified multi-tab workspace shell.
