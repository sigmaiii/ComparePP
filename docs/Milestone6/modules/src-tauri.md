# Module: `src-tauri` (Desktop Shell, Config, Resync & Native Pickers IPC Commands)

- **Path:** `src-tauri/`
- **Crate Type:** Tauri v2 application (`comparepp-desktop` binary + library)
- **Dependencies:** `tauri` v2, `rfd`, `serde`, `serde_json`, `comparepp-core`, `comparepp-folder`, `comparepp-diff`, `comparepp-binary`

---

## 1. Module Structure

```text
src-tauri/
├── Cargo.toml
├── build.rs
├── tauri.conf.json
├── capabilities/
│   └── default.json
└── src/
    ├── main.rs         # Binary shim
    ├── lib.rs          # App builder registering managed state and command handlers
    ├── state.rs        # Thread-safe managed state (`AtomicU64`, cancellation tokens)
    └── commands/
        ├── mod.rs      # Command registry
        ├── system.rs   # Diagnostic & native OS file/folder picker IPC handlers (`rfd`)
        ├── folder.rs   # Folder comparison & sync IPC commands
        ├── text_diff.rs # Text diff, hunk copy & file save IPC commands
        ├── binary_diff.rs # Binary diff, page reading & byte patching IPC commands
        ├── merge.rs    # 3-way merge IPC commands
        └── config.rs   # Configuration persistence & resync binary diff IPC handlers
```

---

## 2. Milestone 6 Registered IPC Commands (`commands/system.rs` & `commands/config.rs`)

| Command Name | Parameters | Return Type | Underlying Engine |
| :--- | :--- | :--- | :--- |
| `pick_path_cmd` | `is_folder: bool` | `Option<String>` | `rfd` Native Dialogs |
| `load_preferences_cmd` | None | `UserPreferences` | `comparepp_core::config::load_preferences` |
| `save_preferences_cmd` | `prefs: UserPreferences` | `()` | `comparepp_core::config::save_preferences` |
| `resync_binary_sample_cmd` | `left: Vec<u8>, right: Vec<u8>, window_size: Option<usize>, min_match: Option<usize>` | `Vec<ResyncDiffOp>` | `comparepp_binary::resync::resync_binary_diff` |
