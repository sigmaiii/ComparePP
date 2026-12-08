# Module: `comparepp-diff` (Milestone 6 Text Diff & 3-Way Merge Engine)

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

## 2. Milestone 6 Integration Status
`comparepp-diff` provides robust 2-way Myers text comparison with intra-line highlighting, encoding sniffing (`encoding_rs`), line-ending preservation, and a complete 4-pane 3-way merge engine (`merge3way.rs`) utilized by both the CLI and desktop UI, supporting live text editing and undo/redo workflows in Milestone 6.
