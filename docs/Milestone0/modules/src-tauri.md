# Module: `src-tauri` (Desktop Shell)

- **Path:** `src-tauri/`
- **Crate Type:** Tauri v2 application (`comparepp-desktop` binary + `comparepp_desktop_lib` library)
- **Dependencies:** `tauri` v2, `tauri-build` v2, `serde`, `serde_json`, and all four workspace engine crates

---

## 1. Module Structure

```text
src-tauri/
├── Cargo.toml                  # Declares binary + library crate types (`staticlib`, `cdylib`, `rlib`)
├── build.rs                    # Runs `tauri_build::build()` to embed config, icons & capabilities
├── tauri.conf.json             # App identifier, Vite devUrl (1420), frontendDist, window geometry
├── capabilities/
│   └── default.json            # Tauri v2 explicit permission manifest for the `main` window
├── icons/
│   ├── 32x32.png               # RGBA app icon (32x32)
│   ├── 128x128.png             # RGBA app icon (128x128)
│   └── icon.ico                # Windows executable & taskbar icon
└── src/
    ├── main.rs                 # Minimal binary shim hiding extra Windows console in release builds
    ├── lib.rs                  # `run()` app builder registering `AppState` and IPC command handlers
    ├── state.rs                # Thread-safe managed state (`AtomicU64` + `Mutex<Vec<String>>`)
    └── commands/
        ├── mod.rs              # Command module registry
        └── system.rs           # Milestone 0 diagnostic IPC handlers
```

---

## 2. Main Flows

### 2.1 Application Boot Sequence
1. `main.rs` calls `comparepp_desktop_lib::run()` (splitting into `lib.rs` is Tauri v2's canonical structure so `state.rs` and command helpers are easily testable via `cargo test`).
2. `tauri::Builder::default()` registers `AppState::default()` via `.manage(...)`.
3. `.invoke_handler(tauri::generate_handler![...])` binds Rust functions annotated with `#[tauri::command]` into the IPC router.
4. `.run(tauri::generate_context!())` creates the native WebView2/WebKit window, loads `http://localhost:1420` (dev) or embedded `../ui/dist` (release), and starts the event loop.

### 2.2 Milestone 0 Registered IPC Commands (`commands/system.rs`)
| Command Name | Parameters | Return Type | Underlying Engine Crate |
| :--- | :--- | :--- | :--- |
| `get_app_info` | *(none)* | `AppInfo` | `comparepp-core::app_info` |
| `ping_engine` | `name: String` | `PingResponse` | `AppState::record_ipc_call` |
| `sniff_sample` | `bytes: Vec<u8>` | `SniffResponse` | `comparepp-core::{detect_content_kind, detect_line_ending}` |
| `inspect_sample_bytes` | `bytes: Vec<u8>, endianness: Endianness` | `ByteInspection` | `comparepp-binary::inspect_bytes` |

---

## 3. Notable Design Details

### 3.1 Concurrency-Safe `AppState` (`state.rs`)
Tauri executes commands across a thread pool, requiring managed state to be `Send + Sync`:
- **Lock-free counter:** `ipc_call_count: AtomicU64` uses `fetch_add(1, Ordering::Relaxed)` so telemetry increments never block concurrent file/folder operations.
- **Guarded collection:** `recent_sessions: Mutex<Vec<String>>` deduplicates and caps recent session history at 10 items safely across threads.
- **Future milestones:** `AppState` will expand with `HashMap<SessionId, Arc<AtomicBool>>` cancellation tokens (Milestone 1) and cached open file handles for paged binary reading (Milestone 3).

### 3.2 Tauri v2 Capability Security (`capabilities/default.json`)
Tauri v2 adopts least-privilege permissions by default. Currently only `core:default` is granted to the `main` window. As we add native folder pickers (`tauri-plugin-dialog`) in Milestone 1, we will grant only the exact dialog permissions needed rather than broad unrestricted filesystem access from JavaScript—keeping all actual disk I/O strictly inside audited Rust commands.
