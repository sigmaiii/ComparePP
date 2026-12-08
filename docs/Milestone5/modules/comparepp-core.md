# Module: `comparepp-core` (Milestone 5 Core Engine & JSON Config Persistence)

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

## 2. Milestone 5 Additions (`config.rs`)

- **`ThemeMode`**: `Dark`, `Light`, `System` (Serde `camelCase`, default: `Dark`).
- **`SavedSession`**: `id: String`, `name: String`, `kind: SessionKind`, `left_path: String`, `right_path: String`, `base_path: Option<String>` (Serde `camelCase`).
- **`UserPreferences`**: `theme: ThemeMode`, `saved_sessions: Vec<SavedSession>`, `recent_sessions: Vec<SavedSession>` (Default implementation).
- **`load_preferences(path: &Path) -> Result<UserPreferences>`**: Returns `Ok(UserPreferences::default())` if `!path.exists()`, otherwise reads & deserializes JSON.
- **`save_preferences(path: &Path, prefs: &UserPreferences) -> Result<()>`**: Creates parent directories as needed and writes pretty JSON.

---

## 3. Unit Test Coverage (11 Tests)
`comparepp-core` includes 11 comprehensive unit tests covering detection, error display, engine metadata, and JSON config default/round-trip persistence using `tempfile`.
