# Module: `src-tauri` (Desktop Shell & IPC Integration)

- **Path:** `src-tauri/`
- **Crate Type:** Tauri v2 application (`comparepp-desktop` binary + library)
- **Dependencies:** `tauri` v2, `serde`, `serde_json`, `comparepp-core`, `comparepp-folder`, `comparepp-diff`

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
    ├── state.rs        # Thread-safe managed state (`AtomicU64`, `Mutex<Vec<String>>`, `Arc<AtomicBool>`)
    └── commands/
        ├── mod.rs      # Command registry
        ├── system.rs   # Milestone 0 diagnostic IPC handlers
        ├── folder.rs   # Milestone 1 folder comparison & sync IPC commands
        └── text_diff.rs # Milestone 2 text diff, hunk copy & file save IPC commands
```

---

## 2. Milestone 2 Registered IPC Commands (`commands/text_diff.rs`)

| Command Name | Parameters | Return Type | Underlying Engine |
| :--- | :--- | :--- | :--- |
| `diff_text_files_cmd` | `left_path: String, right_path: String, options: Option<TextDiffOptions>` | `TextDiffResult` | `comparepp_diff::diff_files` |
| `diff_text_strings_cmd` | `left_text: String, right_text: String, options: Option<TextDiffOptions>` | `TextDiffResult` | `comparepp_diff::diff_text` |
| `copy_text_hunk_cmd` | `left_text: String, right_text: String, hunk_id: usize, direction: CopyDirection, options: Option<TextDiffOptions>` | `(String, String)` | `comparepp_diff::copy_hunk` |
| `save_text_file_cmd` | `path: String, content: String, line_ending: LineEnding` | `()` | `comparepp_diff::save_text_file` |

---

## 3. Concurrency-Safe `AppState` (`state.rs`)
`AppState` maintains thread-safe telemetry and session history across IPC invocations:
- **`ipc_call_count: AtomicU64`**: Lock-free telemetry counter incremented on every command call.
- **`recent_sessions: Mutex<Vec<String>>`**: Tracks recent folder and text comparison sessions.
- **`folder_scan_cancel: Arc<AtomicBool>`**: Cooperative cancellation token for recursive directory scans.
