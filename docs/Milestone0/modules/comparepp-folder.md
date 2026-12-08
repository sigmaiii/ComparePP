# Module: `comparepp-folder`

- **Path:** `crates/comparepp-folder/`
- **Crate Type:** Pure Rust library (`rlib`)
- **Dependencies:** `comparepp-core`, `serde`

---

## 1. Module Structure

```text
crates/comparepp-folder/
├── Cargo.toml
└── src/
    └── lib.rs      # Comparison rule enums, aligned FolderEntry DTOs, and status aggregation
```

In Milestone 1, `src/` will expand into focused submodules:
- `scanner.rs` — parallel directory traversal (`walkdir` + `rayon`) with `Arc<AtomicBool>` cancellation.
- `rules.rs` — metadata, streaming CRC32 (`crc32fast`), BLAKE3 (`blake3`), and short-circuiting byte-by-byte binary comparators.
- `sync.rs` — dry-run Action Plan generator and safe execution (Recycle Bin deletion via `trash`).

---

## 2. Main Flows

### 2.1 Aligned Folder Tree Model
A folder compare session produces a collection of `FolderEntry` records keyed by normalized forward-slash relative path (e.g., `assets/logo.png`). Each entry carries:
- `status: EntryStatus` (`Identical`, `Different`, `LeftOnly`, `RightOnly`, `TypeMismatch`, `Error`)
- `left: Option<SideMetadata>` (file size, modified timestamp, directory flag)
- `right: Option<SideMetadata>`

Using `Option<SideMetadata>` for both sides naturally models orphans (`LeftOnly` has `left: Some(...)`, `right: None`) without sentinel values or nullable bugs.

### 2.2 Comparison Strategy Pipeline (Designed for Milestone 1)

```mermaid
flowchart LR
    Pair["Matched Relative Path (Left & Right)"] --> TypeCheck{"Both files or both dirs?"}
    TypeCheck -- Mismatch --> TM["EntryStatus::TypeMismatch"]
    TypeCheck -- Both Files --> Rule{"Selected CompareRule"}
    Rule -- Metadata --> Meta["Compare size + mtime (±tolerance)"]
    Rule -- Crc32 / Blake3 --> SizeFast1{"Sizes equal?"}
    SizeFast1 -- No --> Diff["EntryStatus::Different"]
    SizeFast1 -- Yes --> Hash["Stream 64 KB chunks -> compare digest"]
    Rule -- BinaryByteByByte --> SizeFast2{"Sizes equal?"}
    SizeFast2 -- No --> Diff
    SizeFast2 -- Yes --> ByteCmp["Stream 64 KB chunks -> stop at 1st differing byte"]
```

---

## 3. Algorithm Worth Describing: Directory Status Aggregation Lattice

In a folder comparison tree, a collapsed folder row immediately tells you whether anything inside it differs, has orphans, or hit an I/O error. `aggregate_directory_status(children: &[EntryStatus]) -> EntryStatus` computes a parent directory's status from its direct children in a single $O(k)$ pass with early exit.

### Priority / Severity Rules
1. **`Error` (Highest priority — immediate early return):** If any descendant failed to read (e.g., locked Windows system file), the parent must surface `Error` so silent skips cannot happen.
2. **`TypeMismatch`:** A file on one side vs. a directory on the other takes precedence over normal content diffs.
3. **`Different`:** Any differing child—**or** the presence of *both* `LeftOnly` and `RightOnly` orphans inside the same folder—marks the parent as `Different`.
4. **`LeftOnly` / `RightOnly`:** If all non-identical children are orphans on the *same* side, the parent inherits that orphan direction.
5. **`Identical`:** Empty directories or directories where every child is `Identical`.

This ensures parent folder indicators are mathematically consistent and deterministic regardless of traversal order (critical once Milestone 1 runs scans in parallel with `rayon`).
