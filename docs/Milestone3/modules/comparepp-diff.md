# Module: `comparepp-diff` (Carried over from Milestone 2)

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
    └── diff2way.rs   # 2-way Myers text diffing, intra-line UTF-8 inline spans, hunk copying
```

---

## 2. Milestone 3 Status
`comparepp-diff` remains stable and unchanged in Milestone 3, providing robust text diffing capabilities alongside Milestone 3's new binary diff engine (`comparepp-binary`).
