# Milestone 1 — Folder Comparison Engine, CLI & Desktop Integration

> **Scope:** Recursive Folder Comparison Engine (`comparepp-folder`), multi-threaded directory traversal via `rayon` and `walkdir`, glob pattern filtering (`globset`), streaming file comparison via Metadata, CRC32 (`crc32fast`), BLAKE3 (`blake3`), and binary byte-by-byte short-circuiting, cooperative `Arc<AtomicBool>` cancellation, dry-run synchronization planning & safe execution (`trash`), `comparepp folder` CLI subcommand, Tauri folder IPC commands, and React `FolderCompareView`.

---

## 1. Overall System Architecture (Milestone 1)

ComparePP Milestone 1 builds upon the Milestone 0 architecture by fully implementing the **Folder Comparison Engine (`comparepp-folder`)**, the terminal CLI folder command (`comparepp-cli`), Tauri desktop IPC folder commands, and the interactive React `FolderCompareView`.

Strict engine-UI decoupling remains core:
- `comparepp-folder` operates as a pure-Rust library with zero UI or async runtime dependencies.
- `src-tauri` exposes folder comparison, cancellation, sync planning, and sync execution safely over Tauri IPC.
- `comparepp-cli` invokes the exact same engine functions for terminal automation and CI pipelines.

```mermaid
flowchart TB
    subgraph UI["ui/ (React 19 + TypeScript + Vite + Tailwind v4)"]
        App["App.tsx<br/>Multi-Tab Workspace Shell"]
        FolderView["views/FolderCompare/FolderCompareView.tsx<br/>Folder Compare & Sync View"]
        Api["api/tauri.ts<br/>Typed IPC Client + Browser Mocks"]
        App --> FolderView
        FolderView --> Api
    end

    subgraph Tauri["src-tauri/ (Tauri v2 Desktop Shell)"]
        Main["main.rs -> lib.rs<br/>App Builder & Command Registry"]
        State["state.rs<br/>AppState (AtomicU64 + Arc<AtomicBool>)"]
        Cmds["commands/folder.rs<br/>compare_folders_cmd, cancel_folder_scan, plan_sync, execute_sync"]
        Api <-->|"JSON IPC (invoke)"| Cmds
        Main --> State
        Main --> Cmds
        Cmds --> State
    end

    subgraph Workspace["crates/ (Pure Rust Engine Crates)"]
        Core["comparepp-core<br/>Errors, DTOs, Sniffer"]
        Folder["comparepp-folder<br/>scanner.rs, compare.rs, sync.rs"]
        Cli["comparepp-cli<br/>comparepp folder subcommand"]

        Folder --> Core
        Cli --> Core
        Cli --> Folder
    end

    Cmds --> Folder
```

### Milestone 1 Sequence Diagram: End-to-End Folder Compare & Sync Flow

```mermaid
sequenceDiagram
    participant User
    participant React as FolderCompareView.tsx
    participant Client as api/tauri.ts
    participant Tauri as src-tauri/commands/folder.rs
    participant State as src-tauri/state.rs
    participant Engine as comparepp-folder (scanner/compare/sync)

    User->>React: Clicks "Compare" (Left & Right Roots + Rule)
    React->>Client: compareFolder(left, right, options)
    Client->>Tauri: invoke("compare_folders_cmd", { leftRoot, rightRoot, options })
    Tauri->>State: state.reset_folder_cancel() + record_ipc_call()
    Tauri->>Engine: compare_folders(left, right, options, &cancel_token, progress_cb)
    Engine-->>Tauri: FolderCompareResult (Entries + Summary)
    Tauri-->>Client: JSON FolderCompareResult
    Client-->>React: Typed FolderCompareResult
    React-->>User: Renders Tree, Status Badges & Summary
    
    User->>React: Clicks "Preview Sync (Dry Run)"
    React->>Client: planFolderSync(result, preset)
    Client->>Tauri: invoke("plan_folder_sync", { result, preset })
    Tauri->>Engine: plan_sync(&result, preset)
    Engine-->>Tauri: SyncPlan (Actions + Total Bytes)
    Tauri-->>Client: JSON SyncPlan
    Client-->>React: Render Sync Dry-Run Modal
    
    User->>React: Clicks "Execute Sync"
    React->>Client: executeFolderSync(left, right, plan, useTrash)
    Client->>Tauri: invoke("execute_folder_sync", { leftRoot, rightRoot, plan, useTrash })
    Tauri->>Engine: execute_sync(left_root, right_root, &plan, useTrash)
    Engine-->>Tauri: SyncExecutionReport
    Tauri-->>Client: JSON SyncExecutionReport
    Client-->>React: Refresh Tree & Show Success Report
```

---

## 2. Module Index

| Module | Path | Language / Role | Deep-Dive Documentation |
| :--- | :--- | :--- | :--- |
| **Core Engine** | `crates/comparepp-core` | Rust library — shared types, errors, binary/text sniffing | [comparepp-core.md](./modules/comparepp-core.md) |
| **Folder Engine** | `crates/comparepp-folder` | Rust library — scanner, compare rules, sync planner & execution | [comparepp-folder.md](./modules/comparepp-folder.md) |
| **Text Diff Engine** | `crates/comparepp-diff` | Rust library — 2-way aligned rows & 3-way merge truth table | [comparepp-diff.md](./modules/comparepp-diff.md) |
| **Binary / Hex Engine** | `crates/comparepp-binary` | Rust library — paged binary DTOs, endian decoder, window diff | [comparepp-binary.md](./modules/comparepp-binary.md) |
| **CLI Binary** | `crates/comparepp-cli` | Rust binary — terminal & `comparepp folder` command | [comparepp-cli.md](./modules/comparepp-cli.md) |
| **Desktop Shell** | `src-tauri` | Rust + Tauri v2 — folder IPC commands, cancel token state | [src-tauri.md](./modules/src-tauri.md) |
| **Frontend UI** | `ui` | TypeScript + React + Vite — `FolderCompareView`, typed IPC API | [ui.md](./modules/ui.md) |

---

## 3. Rust Learning Companion (Concepts Introduced in Milestone 1)

1. **Parallel Directory Traversal (`walkdir` + `rayon`):**
   Scanning large directory trees sequentially can saturate I/O wait times. In `crates/comparepp-folder/src/scanner.rs`, `walkdir` collects paths, and `rayon` (`par_bridge()`, `par_iter()`) distributes file comparison across multi-core CPU pools efficiently.
2. **Glob Pattern Filtering (`globset`):**
   Users often want to ignore `target/`, `.git/`, or `node_modules/`. `globset::GlobBuilder` compiles inclusion and exclusion patterns into an optimized matcher evaluated during recursive traversal.
3. **Streaming File Comparison (`BufReader`, `crc32fast`, `blake3`):**
   Rather than loading entire files into memory, `comparepp-folder/src/compare.rs` wraps file handles in `BufReader` with 64 KB chunks, feeding streaming checksums (`crc32fast`) and cryptographic hashes (`blake3`) or performing short-circuiting byte-by-byte comparisons.
4. **Cooperative Cancellation (`Arc<AtomicBool>`):**
   Long-running background scans can be cancelled instantly by the user clicking Stop. An `Arc<AtomicBool>` passed into the scanner loop allows threads to check `cancel.load(Ordering::Relaxed)` frequently and abort cleanly without thread-kill panics.
5. **Safe Deletion (`trash` crate):**
   When synchronizing folders or mirroring, deleted or overwritten files are safely routed to the OS Recycle Bin or Trash via the `trash` crate rather than performing unrecoverable `std::fs::remove_file`.
