# Milestone 5 — Polish, Performance, Persistence & Packaging

> **Scope:** Milestone 5 Polish, Performance, Persistence & Packaging (`comparepp-binary/src/resync.rs` sliding-window resyncing binary diff, `comparepp-core/src/config.rs` JSON preferences & saved bookmarks persistence, `src-tauri/src/commands/config.rs`, React Dark/Light theme toggle, Saved Bookmarks panel, global keyboard shortcuts `Ctrl+1..4` / `Ctrl+W`, and GitHub Actions CI workflow `.github/workflows/ci.yml`).

---

## 1. Overall System Architecture (Milestone 5)

ComparePP Milestone 5 completes the application suite with advanced sliding-window binary resynchronization, robust JSON user preferences and saved session bookmark persistence, reactive Dark/Light themes, global accessibility keyboard shortcuts, and automated cross-platform GitHub Actions CI.

```mermaid
flowchart TB
    subgraph UI["ui/ (React 19 + TypeScript + Vite + Tailwind v4)"]
        App["App.tsx<br/>Multi-Tab Workspace Shell + Theme State + Keyboard Shortcuts"]
        HomeView["views/HomeView.tsx<br/>Saved Bookmarks & Quick Launch"]
        Api["api/tauri.ts<br/>Typed IPC Client + Preferences/Resync Wrappers + Mocks"]
        App --> HomeView
        HomeView --> Api
        Api -->|"invoke"| Tauri
    end

    subgraph Tauri["src-tauri/ (Tauri v2 Desktop Shell)"]
        Main["main.rs -> lib.rs<br/>App Builder & Command Registry"]
        State["state.rs<br/>AppState & Telemetry"]
        Cmds["commands/<br/>folder.rs, text_diff.rs, binary_diff.rs, merge.rs, config.rs"]
        Main --> State
        Main --> Cmds
        Cmds --> State
    end

    subgraph Workspace["crates/ (Pure Rust Engine Crates)"]
        Core["comparepp-core<br/>Errors, DTOs, config.rs (Preferences & Bookmarks)"]
        Folder["comparepp-folder<br/>Scanner, Rules, Sync Planner"]
        Diff["comparepp-diff<br/>Text Diff, Encoding, 3-Way Merge"]
        Binary["comparepp-binary<br/>Paged Reader, Diff Scanner, resync.rs (Sliding-Window Resync)"]
        Cli["comparepp-cli<br/>Terminal CLI & Git Integration"]

        Binary --> Core
        Diff --> Core
        Folder --> Core
        Cli --> Core
        Cli --> Folder
        Cli --> Diff
        Cli --> Binary
    end

    Cmds --> Core
    Cmds --> Folder
    Cmds --> Diff
    Cmds --> Binary
```

### Milestone 5 Sequence Diagram: Preferences Hydration & Resync Binary Diff Flow

```mermaid
sequenceDiagram
    participant User
    participant React as App.tsx / HomeView.tsx
    participant Client as api/tauri.ts
    participant Tauri as src-tauri/commands/config.rs
    participant Engine as comparepp-core / comparepp-binary

    User->>React: Launches desktop app / web preview
    React->>Client: loadPreferences()
    Client->>Tauri: invoke("load_preferences_cmd")
    Tauri->>Engine: load_preferences(path)
    Engine-->>Tauri: UserPreferences (Theme, Saved Bookmarks)
    Tauri-->>Client: JSON UserPreferences
    Client-->>React: Hydrates Zustand Workspace Store & applies theme
    React-->>User: Renders UI with active Theme (Dark/Light) & Bookmarks

    User->>React: Triggers Binary Resync Diff
    React->>Client: resyncBinarySample(leftBytes, rightBytes)
    Client->>Tauri: invoke("resync_binary_sample_cmd", { left, right })
    Tauri->>Engine: resync_binary_diff(left, right, windowSize, minMatch)
    Engine-->>Tauri: Vec<ResyncDiffOp> (Equal, Insert, Delete, Replace)
    Tauri-->>Client: JSON ResyncDiffOps
    Client-->>React: Typed ResyncDiffOp DTOs
    React-->>User: Renders aligned resynchronized binary comparison view
```

---

## 2. Module Index

| Module | Path | Language / Role | Deep-Dive Documentation |
| :--- | :--- | :--- | :--- |
| **Core Engine** | `crates/comparepp-core` | Rust library — shared types, errors, binary/text sniffing, `config.rs` (JSON preferences & bookmarks) | [comparepp-core.md](./modules/comparepp-core.md) |
| **Folder Engine** | `crates/comparepp-folder` | Rust library — scanner, compare rules, sync planner & execution | [comparepp-folder.md](./modules/comparepp-folder.md) |
| **Text & Merge Engine** | `crates/comparepp-diff` | Rust library — 2-way Myers diff, encoding decoding, 3-way merge engine | [comparepp-diff.md](./modules/comparepp-diff.md) |
| **Binary / Hex Engine** | `crates/comparepp-binary` | Rust library — paged binary reader, streaming 64KB diff scanner, `resync.rs` sliding-window resync, patcher | [comparepp-binary.md](./modules/comparepp-binary.md) |
| **CLI Binary** | `crates/comparepp-cli` | Rust binary — terminal `folder`, `diff`, `merge` (`git mergetool` integration) | [comparepp-cli.md](./modules/comparepp-cli.md) |
| **Desktop Shell** | `src-tauri` | Rust + Tauri v2 — IPC command registry including preferences and resync handlers | [src-tauri.md](./modules/src-tauri.md) |
| **Frontend UI** | `ui` | TypeScript + React + Vite — theme toggle, saved bookmarks panel, shortcuts, multi-tab workspace | [ui.md](./modules/ui.md) |

---

## 3. Rust Learning Companion (Concepts Introduced in Milestone 5)

1. **Sliding-Window Resyncing Binary Diff (`resync.rs`):**
   In `crates/comparepp-binary/src/resync.rs`, `resync_binary_diff` detects insertions and deletions that shift byte offsets by scanning ahead within a sliding window for matching runs of `min_match` bytes, emitting precise `Equal`, `Insert`, `Delete`, and `Replace` operations instead of false mismatch cascades.
2. **Persistent JSON Configuration Pattern (`config.rs`):**
   `comparepp-core/src/config.rs` implements robust `load_preferences` and `save_preferences` with automatic parent directory creation (`std::fs::create_dir_all`), Serde `camelCase` serialization, and graceful fallback to defaults when configuration files are missing or malformed.
3. **Tauri v2 Managed State & Config IPC Handlers (`commands/config.rs`):**
   `src-tauri` bridges core persistence and resync capabilities to the frontend through strongly typed Tauri commands (`load_preferences_cmd`, `save_preferences_cmd`, `resync_binary_sample_cmd`).
4. **Cross-Platform CI Automation (`.github/workflows/ci.yml`):**
   GitHub Actions workflow executing parallel validation across Linux, macOS, and Windows for Cargo tests, desktop build checks, Vitest UI unit tests, and TypeScript production bundling.
