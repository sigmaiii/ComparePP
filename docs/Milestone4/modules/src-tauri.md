# Module: `src-tauri` (Desktop Shell & 3-Way Merge IPC Integration)

- **Path:** `src-tauri/`
- **Crate Type:** Tauri v2 application (`comparepp-desktop` binary + library)
- **Dependencies:** `tauri` v2, `serde`, `serde_json`, `comparepp-core`, `comparepp-folder`, `comparepp-diff`, `comparepp-binary`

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
        ├── system.rs   # Diagnostic IPC handlers
        ├── folder.rs   # Folder comparison & sync IPC commands
        ├── text_diff.rs # Text diff, hunk copy & file save IPC commands
        ├── binary_diff.rs # Binary diff, page reading & byte patching IPC commands
        └── merge.rs    # Milestone 4 3-way merge IPC commands (`merge_text_files_cmd`, `merge_text_strings_cmd`, `resolve_merge_conflict_cmd`)
```

---

## 2. Milestone 4 Registered IPC Commands (`commands/merge.rs`)

| Command Name | Parameters | Return Type | Underlying Engine |
| :--- | :--- | :--- | :--- |
| `merge_text_files_cmd` | `base_path: String, local_path: String, remote_path: String` | `MergeResult` | `comparepp_diff::merge3way::merge_files` |
| `merge_text_strings_cmd` | `base_text: String, local_text: String, remote_text: String` | `MergeResult` | `comparepp_diff::merge3way::merge_three_way` |
| `resolve_merge_conflict_cmd` | `result: MergeResult, conflict_index: usize, choice: ConflictChoice` | `MergeResult` | `comparepp_diff::merge3way::apply_conflict_choice` |

---

## 3. State & Telemetry Integration
All commands increment the shared atomic telemetry counter (`ipc_call_count`) in `AppState` and log invocation metrics safely without blocking the main event loop.
