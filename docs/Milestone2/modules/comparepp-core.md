# Module: `comparepp-core` (Unchanged in Milestone 2)

- **Path:** `crates/comparepp-core/`
- **Crate Type:** Pure Rust library (`rlib`)
- **Dependencies:** `serde`, `thiserror` (zero UI, zero async runtime, zero OS-specific crates)

---

## 1. Module Structure

```text
crates/comparepp-core/
├── Cargo.toml
└── src/
    ├── lib.rs      # Public API re-exports + `app_info()` engine metadata
    ├── error.rs    # Unified `CompareError` enum & `Result<T>` alias
    ├── types.rs    # Shared Serde DTOs (`AppInfo`, `SessionKind`, `ContentKind`, `LineEnding`)
    └── detect.rs   # Allocation-free binary/text sniffing & line-ending detection
```

---

## 2. Milestone 2 Status
`comparepp-core` remains stable and unchanged during Milestone 2. Its unified error handling (`CompareError::IoWithPath`, `CompareError::InvalidPath`) and shared DTOs (`ContentKind`, `LineEnding`) are directly utilized by `comparepp-diff`, `comparepp-cli`, and `src-tauri`.
