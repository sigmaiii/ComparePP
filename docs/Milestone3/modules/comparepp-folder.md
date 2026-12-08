# Module: `comparepp-folder` (Carried over from Milestone 2)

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

## 2. Milestone 3 Integration Status
`comparepp-folder` is unchanged in Milestone 3. Its folder comparison results (`FolderEntry`) integrate directly with the frontend workspace: clicking the Hex compare button or double-clicking differing binary/text files opens the respective comparison view in the multi-tab workspace.
