# Module: `src-tauri` (Desktop Shell & Binary IPC Integration)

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
    ├── state.rs        # Thread-safe managed state (`AtomicU64`, `folder_scan_cancel`, `binary_scan_cancel`)
    └── commands/
        ├── mod.rs      # Command registry
        ├── system.rs   # Milestone 0 diagnostic IPC handlers
        ├── folder.rs   # Milestone 1 folder comparison & sync IPC commands
        ├── text_diff.rs # Milestone 2 text diff, hunk copy & file save IPC commands
        └── binary_diff.rs # Milestone 3 binary diff, page reading & byte patching IPC commands
```

---

## 2. Milestone 3 Registered IPC Commands (`commands/binary_diff.rs`)

| Command Name | Parameters | Return Type | Underlying Engine |
| :--- | :--- | :--- | :--- |
| `scan_binary_diff_cmd` | `left_path: String, right_path: String` | `BinaryDiffSummary` | `comparepp_binary::scan_binary_diff_map` |
| `cancel_binary_scan` | None | `()` | `AppState::cancel_binary_scan` |
| `read_binary_page_cmd` | `left_path: String, right_path: String, offset: u64, length: usize` | `BinaryPage` | `comparepp_binary::read_binary_page` |
| `copy_binary_range_cmd` | `src_path: String, dst_path: String, range: ByteRange` | `()` | `comparepp_binary::copy_byte_range` |

---

## 3. Concurrency-Safe `AppState` (`state.rs`)
`AppState` maintains thread-safe telemetry and cancellation tokens across IPC invocations:
- **`ipc_call_count: AtomicU64`**: Lock-free telemetry counter incremented on every command call.
- **`recent_sessions: Mutex<Vec<String>>`**: Tracks recent comparison sessions.
- **`folder_scan_cancel: Arc<AtomicBool>`**: Cooperative cancellation token for recursive directory scans.
- **`binary_scan_cancel: Arc<AtomicBool>`**: Cooperative cancellation token for binary diff scans.
