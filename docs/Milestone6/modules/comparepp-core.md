# Module: `comparepp-core` (Milestone 6 Core Engine & JSON Config Persistence)

- **Path:** `crates/comparepp-core/`
- **Crate Type:** Pure Rust library (`rlib`)
- **Dependencies:** `serde`, `thiserror`, `tempfile` (zero UI, zero async runtime)

---

## 1. Module Structure

```text
crates/comparepp-core/
├── Cargo.toml
└── src/
    ├── lib.rs      # Public API re-exports + `app_info()` engine metadata
    ├── error.rs    # Unified `CompareError` enum & `Result<T>` alias
    ├── types.rs    # Shared Serde DTOs (`AppInfo`, `SessionKind`, `ContentKind`, `LineEnding`)
    ├── detect.rs   # Allocation-free binary/text sniffing & line-ending detection
    └── config.rs   # JSON user preferences, theme modes, saved bookmarks, and persistence (`load_preferences`, `save_preferences`)
```

---

## 2. Milestone 6 Integration Status

`comparepp-core` provides robust configuration persistence (`config.rs`), content sniffing, error types, and shared DTOs supporting Milestone 6 quality of life and preferences hydration.

---

## 3. Unit Test Coverage (11 Tests)
`comparepp-core` includes 11 comprehensive unit tests covering detection, error display, engine metadata, and JSON config default/round-trip persistence using `tempfile`.
