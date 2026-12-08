# Module: `src-tauri` (Desktop Shell & IPC Integration)

- **Path:** `src-tauri/`
- **Crate Type:** Tauri v2 application (`comparepp-desktop` binary + library)
- **Dependencies:** `tauri` v2, `serde`, `serde_json`, `comparepp-core`, `comparepp-folder`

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
        └── folder.rs   # Milestone 1 folder comparison & sync IPC commands
```

---

## 2. Milestone 1 Registered IPC Commands (`commands/folder.rs`)

| Command Name | Parameters | Return Type | Underlying Engine |
| :--- | :--- | :--- | :--- |
| `compare_folders_cmd` | `left_root: String, right_root: String, options: Option<FolderCompareOptions>` | `FolderCompareResult` | `comparepp_folder::compare_folders` |
| `cancel_folder_scan` | *(none)* | `()` | `AppState::cancel_folder_scan` |
| `plan_folder_sync` | `result: FolderCompareResult, preset: SyncPreset` | `SyncPlan` | `comparepp_folder::plan_sync` |
| `execute_folder_sync` | `left_root: String, right_root: String, plan: SyncPlan, use_trash: bool` | `SyncExecutionReport` | `comparepp_folder::execute_sync` |

---

## 3. Concurrency-Safe `AppState` (`state.rs`)
In Milestone 1, `AppState` is enhanced with a thread-safe folder scan cancellation token:
- **`folder_scan_cancel: Arc<AtomicBool>`**: Allows asynchronous cancellation of active parallel scans when `cancel_folder_scan` is invoked from the UI.
- **`ipc_call_count: AtomicU64`**: Lock-free telemetry counter.
- **`recent_sessions: Mutex<Vec<String>>`**: Tracks recent comparison/sync sessions.
