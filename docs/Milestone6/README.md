# Milestone 6 — Quality of Life & UX Hardening

> **Scope:** Milestone 6 Quality of Life & UX Hardening (`I-001` mounted tab state persistence in `App.tsx`, `I-002` dismissible error banners across all comparison views, `QoL-001` native OS file/folder pickers via `rfd` and `src-tauri/src/commands/system.rs::pick_path_cmd`, `QoL-002` Light Mode pastel surfaces and high-contrast dark text, `QoL-003` & `QoL-004` live editable Text Compare panes with 50-entry Undo/Redo history stack (`Ctrl+Z` / `Ctrl+Y`), and `QoL-005` increased pane gaps and 8-byte hex column spacing).

---

## 1. Overall System Architecture (Milestone 6)

ComparePP Milestone 6 hardens the desktop and web experience with robust tab state persistence, native OS file and folder dialog picking, polished pastel Light Mode contrast, live editable text comparison panes with full undo/redo history, dismissible error banners, and refined layout spacing.

```mermaid
flowchart TB
    subgraph UI["ui/ (React 19 + TypeScript + Vite + Tailwind v4)"]
        App["App.tsx<br/>Mounted Tabs (I-001) + Theme State + Bookmarks + Shortcuts"]
        Views["FolderCompare, TextCompare (Undo/Redo QoL-003/004), HexCompare, MergeCompare"]
        Banners["Error Banners (I-002) + Native Browse Pickers (QoL-001)"]
        Api["api/tauri.ts<br/>Typed IPC Client + pickPath + Preferences + Mocks"]
        App --> Views
        Views --> Banners
        Views --> Api
        Api -->|"invoke"| Tauri
    end

    subgraph Tauri["src-tauri/ (Tauri v2 Desktop Shell)"]
        Main["main.rs -> lib.rs<br/>App Builder & Command Registry"]
        State["state.rs<br/>AppState & Telemetry"]
        Cmds["commands/<br/>folder.rs, text_diff.rs, binary_diff.rs, merge.rs, config.rs, system.rs"]
        Main --> State
        Main --> Cmds
        Cmds --> State
    end

    subgraph Workspace["crates/ (Pure Rust Engine Crates)"]
        Core["comparepp-core<br/>Errors, DTOs, config.rs"]
        Folder["comparepp-folder<br/>Scanner, Rules, Sync Planner"]
        Diff["comparepp-diff<br/>Text Diff, Encoding, 3-Way Merge"]
        Binary["comparepp-binary<br/>Paged Reader, Diff Scanner, resync.rs"]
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

### Milestone 6 Sequence Diagram: Native File/Folder Picker & Tab Persistence Flow

```mermaid
sequenceDiagram
    participant User
    participant React as App.tsx / Views
    participant Client as api/tauri.ts
    participant Tauri as src-tauri/commands/system.rs
    participant RFD as rfd (Native Dialogs)

    User->>React: Clicks "Browse..." button
    React->>Client: pickPath("file" or "folder")
    Client->>Tauri: invoke("pick_path_cmd", { isFolder: boolean })
    Tauri->>RFD: FileDialog / FolderDialog.pick()
    RFD-->>Tauri: Selected absolute path string
    Tauri-->>Client: Result<String>
    Client-->>React: Hydrates input field path state
    React-->>User: Displays selected path in view input

    User->>React: Switches tabs (Home ↔ Folder ↔ Text)
    React->>React: I-001 Mounted Tab Hiding (display: none/block)
    React-->>User: Instantly restores active paths, results, & scroll positions across tab switches
```

---

## 2. Module Index

| Module | Path | Language / Role | Deep-Dive Documentation |
| :--- | :--- | :--- | :--- |
| **Core Engine** | `crates/comparepp-core` | Rust library — shared types, errors, binary/text sniffing, config | [comparepp-core.md](./modules/comparepp-core.md) |
| **Folder Engine** | `crates/comparepp-folder` | Rust library — scanner, compare rules, sync planner & execution | [comparepp-folder.md](./modules/comparepp-folder.md) |
| **Text & Merge Engine** | `crates/comparepp-diff` | Rust library — 2-way Myers diff, encoding decoding, 3-way merge engine | [comparepp-diff.md](./modules/comparepp-diff.md) |
| **Binary / Hex Engine** | `crates/comparepp-binary` | Rust library — paged reader, streaming diff scanner, sliding-window resync, patcher | [comparepp-binary.md](./modules/comparepp-binary.md) |
| **CLI Binary** | `crates/comparepp-cli` | Rust binary — terminal `folder`, `diff`, `merge` (`git mergetool` integration) | [comparepp-cli.md](./modules/comparepp-cli.md) |
| **Desktop Shell** | `src-tauri` | Rust + Tauri v2 — IPC command registry including `rfd` native picker (`system.rs`) | [src-tauri.md](./modules/src-tauri.md) |
| **Frontend UI** | `ui` | TypeScript + React + Vite — tab persistence, error banners, native pickers, pastel Light Mode, live edit undo/redo | [ui.md](./modules/ui.md) |

---

## 3. Milestone 6 Hardening Summary

1. **Tab State Persistence (`I-001`):**
   Tabs remain mounted in `App.tsx` utilizing hidden DOM states (`hidden` / `block`), preserving path inputs, comparison results, scroll positions, and active states across user tab switches.
2. **Dismissible Error Banners (`I-002`):**
   Standardized dismissible alert banners across Folder, Text, Hex/Binary, and 3-Way Merge views for clear error feedback without interrupting workflow.
3. **Native File & Folder Pickers (`QoL-001`):**
   Integrated `rfd` in `src-tauri/src/commands/system.rs::pick_path_cmd` exposed via `pickPath` in `ui/src/api/tauri.ts` and Browse buttons across all comparison views.
4. **Pastel Light Mode Contrast (`QoL-002`):**
   Refined Light Mode with soft pastel surface tones and dark high-contrast text (`dark:` class synchronization on `<html>`).
5. **Live Editing & Undo/Redo (`QoL-003` & `QoL-004`):**
   Live editable Left/Right panes in `TextCompareView` Edit Mode paired with a 50-entry Undo/Redo history stack (`Ctrl+Z` / `Ctrl+Y`).
6. **Spacing & Layout Polish (`QoL-005`):**
   Increased pane gaps and 8-byte hex column grouping spacing in `HexCompareView` and side-by-side comparison interfaces.
