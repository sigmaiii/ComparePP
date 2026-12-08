# Module: `comparepp-folder` (Carried over from Milestone 1)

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

## 2. Milestone 2 Integration Status
`comparepp-folder` is unchanged in Milestone 2. Its folder comparison results (`FolderEntry`) integrate directly with the frontend workspace: double-clicking a file entry in `FolderCompareView` opens a side-by-side text comparison tab (`TextCompareView`) referencing `leftPath` and `rightPath`.
