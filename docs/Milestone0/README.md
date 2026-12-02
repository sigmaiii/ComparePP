# Milestone 0 — Architecture, Modules & Engineering Guide

> **Scope:** Project scaffolding, Cargo workspace architecture, Tauri v2 desktop shell, React + Vite + TypeScript UI shell, typed Rust ↔ TypeScript IPC bridge, initial pure-Rust algorithms, and automated test foundation.

---

## 1. Overall System Architecture

ComparePP is structured as a **layered monorepo** combining a **Rust Cargo Workspace** (for all performance-critical file I/O, binary inspection, hashing, diffing, and CLI execution) with a **Tauri v2 + React/Vite/TypeScript** desktop shell.

The single most important architectural rule established in Milestone 0 is **strict engine-UI decoupling**:

- None of the core engine crates (`comparepp-core`, `comparepp-folder`, `comparepp-diff`, `comparepp-binary`) depend on `tauri` or any UI framework.
- `src-tauri` is a **thin adapter layer** that manages session state and exposes engine functions over Tauri IPC commands.
- `comparepp-cli` reuses the exact same engine crates directly from the command line (enabling `git difftool` and `git mergetool`).

```mermaid
flowchart TB
    subgraph UI["ui/ (React 19 + TypeScript + Vite + Tailwind v4)"]
        App["App.tsx<br/>Multi-Tab Workspace Shell"]
        Store["store/workspaceStore.ts<br/>Zustand Tab State"]
        Home["views/HomeView.tsx<br/>Launcher & IPC Playground"]
        Api["api/tauri.ts<br/>Typed IPC Client + Preview Fallback"]
        App --> Store
        App --> Home
        Home --> Api
    end

    subgraph Tauri["src-tauri/ (Tauri v2 Desktop Shell)"]
        Main["main.rs -> lib.rs<br/>App Builder & Command Registry"]
        State["state.rs<br/>AppState (AtomicU64 + Mutex)"]
        Cmds["commands/system.rs<br/>#[tauri::command] Handlers"]
        Api <-->|"JSON IPC (invoke)"| Cmds
        Main --> State
        Main --> Cmds
        Cmds --> State
    end

    subgraph Workspace["crates/ (Pure Rust Engine Crates)"]
        Core["comparepp-core<br/>Errors, DTOs, Content & EOL Sniffer"]
        Folder["comparepp-folder<br/>Folder Rules, Tree DTOs, Status Aggregation"]
        Diff["comparepp-diff<br/>2-Way Alignment DTOs, 3-Way Merge Resolver"]
        Binary["comparepp-binary<br/>Paged Binary DTOs, Endian Inspector, Window Diff"]
        Cli["comparepp-cli<br/>clap CLI Binary (comparepp)"]

        Folder --> Core
        Diff --> Core
        Binary --> Core
        Cli --> Core
    end

    Cmds --> Core
    Cmds --> Binary
```

### Cargo Workspace Dependency Graph

Notice that dependencies flow strictly downward toward `comparepp-core` (a Directed Acyclic Graph with zero circular dependencies):

```mermaid
graph LR
    Desktop["src-tauri (comparepp-desktop)"] --> Core["comparepp-core"]
    Desktop --> Folder["comparepp-folder"]
    Desktop --> Diff["comparepp-diff"]
    Desktop --> Binary["comparepp-binary"]
    Cli["comparepp-cli"] --> Core
    Folder --> Core
    Diff --> Core
    Binary --> Core
```

---

## 2. Module Index

Each module has a dedicated deep-dive document describing its directory layout, data flows, key algorithms, and Rust learning notes:

| Module | Path | Language / Role | Deep-Dive Documentation |
| :--- | :--- | :--- | :--- |
| **Core Engine** | `crates/comparepp-core` | Rust library — shared types, errors, binary/text & EOL sniffing | [comparepp-core.md](./modules/comparepp-core.md) |
| **Folder Engine** | `crates/comparepp-folder` | Rust library — directory compare contracts & status aggregation | [comparepp-folder.md](./modules/comparepp-folder.md) |
| **Text Diff Engine** | `crates/comparepp-diff` | Rust library — 2-way aligned rows & 3-way merge truth table | [comparepp-diff.md](./modules/comparepp-diff.md) |
| **Binary / Hex Engine** | `crates/comparepp-binary` | Rust library — paged binary DTOs, endian decoder, window diff | [comparepp-binary.md](./modules/comparepp-binary.md) |
| **CLI Binary** | `crates/comparepp-cli` | Rust binary — terminal & Git `difftool`/`mergetool` entry point | [comparepp-cli.md](./modules/comparepp-cli.md) |
| **Desktop Shell** | `src-tauri` | Rust + Tauri v2 — IPC commands, thread-safe `AppState`, security capabilities | [src-tauri.md](./modules/src-tauri.md) |
| **Frontend UI** | `ui` | TypeScript + React + Vite — multi-tab shell, Zustand store, typed IPC client | [ui.md](./modules/ui.md) |
| **Test Coverage Plan** | `docs/Milestone0/TEST_PLAN.md` | Cross-stack QA & test strategy | [TEST_PLAN.md](./TEST_PLAN.md) |

---

## 3. End-to-End Request Flow (Milestone 0 IPC Round-Trip)

When a user clicks an action in the React UI (such as testing the byte inspector or sniffing a file header), the request traverses five explicit layers:

```mermaid
sequenceDiagram
    participant User
    participant React as ui/src/views/HomeView.tsx
    participant Client as ui/src/api/tauri.ts
    participant Tauri as src-tauri/src/commands/system.rs
    participant State as src-tauri/src/state.rs
    participant Engine as crates/comparepp-core / binary

    User->>React: Clicks "Test PNG Header"
    React->>Client: sniffSample([0x89, 0x50, ...])
    Client->>Tauri: invoke("sniff_sample", { bytes })
    Tauri->>State: state.record_ipc_call() (AtomicU64)
    Tauri->>Engine: detect_content_kind(&bytes) + detect_line_ending(&bytes)
    Engine-->>Tauri: (ContentKind::Binary, LineEnding::Crlf)
    Tauri-->>Client: JSON { contentKind: "binary", lineEnding: "crlf", byteLength: 12 }
    Client-->>React: Typed SniffResponse
    React-->>User: Renders classified result in UI
```

---

## 4. Rust Learning Companion (Concepts Introduced in Milestone 0)

Because ComparePP is also a hands-on vehicle for learning Rust, here are the core Rust concepts already at work in Milestone 0 and where to see them in the code:

1. **Cargo Workspaces (`Cargo.toml`):**
   A virtual workspace groups multiple crates so they share one `Cargo.lock`, one `target/` build cache, and centralized dependency versions (`[workspace.dependencies]`). Individual crates inherit versions via `serde.workspace = true`.
2. **Borrowing & Slices (`&[u8]` vs `Vec<u8>`):**
   In `crates/comparepp-core/src/detect.rs` and `crates/comparepp-binary/src/lib.rs`, functions accept `&[u8]` (an immutable borrowed view of contiguous bytes) instead of `Vec<u8>`. That avoids unnecessary heap allocations and allows callers to pass arrays, vectors, or file buffers interchangeably.
3. **Explicit Error Handling (`Result<T, E>` + `thiserror`):**
   Rust does not use exceptions. `crates/comparepp-core/src/error.rs` defines `CompareError` with `#[derive(thiserror::Error)]`, enabling automatic `std::io::Error` conversion (`#[from]`) and concise error propagation with `?`.
4. **Algebraic Data Types (`enum`) & Exhaustive `match`:**
   `EntryStatus`, `CompareRule`, `MergeResolution`, and `Endianness` are Rust enums. Whenever you `match` on them, the compiler enforces that every variant is handled—eliminating whole classes of missed-state bugs as the app grows.
5. **Compile-Time JSON Bridging (`serde`):**
   `#[derive(Serialize, Deserialize)]` paired with `#[serde(rename_all = "camelCase")]` translates Rust `snake_case` fields into idiomatic TypeScript `camelCase` JSON automatically.
6. **Thread-Safe Shared State (`AtomicU64` + `Mutex<T>`):**
   Tauri invokes commands on a multi-threaded runtime, so `src-tauri/src/state.rs` stores counters in `AtomicU64` (lock-free) and mutable collections inside `Mutex<Vec<String>>` so the compiler statically guarantees freedom from data races.

---

## 5. Local Windows Environment Notes

- **Rust Toolchain (`rustup`):** Installed in `%USERPROFILE%\.cargo\bin`.
  - Default target: `stable-x86_64-pc-windows-msvc` (recommended by Tauri for Windows desktop builds; requires Visual Studio 2022 C++ Build Tools).
  - Companion target: `stable-x86_64-pc-windows-gnu` (bundles MinGW `gcc`/`ld` so pure-Rust workspace crates and unit tests compile and run even before Visual Studio Build Tools are installed).
- **Installing Visual Studio C++ Build Tools (for full native MSVC Tauri builds on Windows):**
  Run in an **Administrator PowerShell**:
  ```powershell
  winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
  ```
- **Node.js / PowerShell Execution Policy:**
  If PowerShell blocks `npm.ps1`, either use `npm.cmd` or allow local scripts for your user:
  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
  ```
