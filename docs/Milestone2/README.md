# Milestone 2 — Side-by-Side Text Compare, Encoding & Desktop Integration

> **Scope:** 2-way Myers text diffing engine (`comparepp-diff`), character encoding & BOM decoding (`encoding_rs` supporting UTF-8, UTF-16 LE/BE with BOM, Windows-1252 fallback), intra-line character `InlineSpan` highlights, bidirectional `copy_hunk` synchronization, EOL-preserving `save_text_file` (`\r\n`, `\n`, `\r`), `comparepp diff` CLI subcommand, Tauri text diff IPC commands, and React `TextCompareView` + `FolderCompareView` double-click workspace integration.

---

## 1. Overall System Architecture (Milestone 2)

ComparePP Milestone 2 builds upon Milestone 1 by fully activating the **Text Diff Engine (`comparepp-diff`)**, encoding detection, the terminal `comparepp diff` CLI subcommand, Tauri desktop text diff IPC commands, and the interactive React side-by-side `TextCompareView`.

Strict engine-UI decoupling remains core:
- `comparepp-diff` operates as a pure-Rust library with zero UI or async runtime dependencies.
- `src-tauri` exposes text diffing, hunk copying, and file saving safely over Tauri IPC.
- `comparepp-cli` invokes the exact same engine functions for terminal automation and CI pipelines.

```mermaid
flowchart TB
    subgraph UI["ui/ (React 19 + TypeScript + Vite + Tailwind v4)"]
        App["App.tsx<br/>Multi-Tab Workspace Shell"]
        FolderView["views/FolderCompare/FolderCompareView.tsx<br/>Folder Compare & Double-Click Navigation"]
        TextView["views/TextCompare/TextCompareView.tsx<br/>Side-by-Side Synchronized Text Diff & Editor"]
        Api["api/tauri.ts<br/>Typed IPC Client + Browser Mocks"]
        App --> FolderView
        App --> TextView
        FolderView -->|"Double-click file"| Api
        TextView --> Api
        Api -->|"invoke"| Tauri
    end

    subgraph Tauri["src-tauri/ (Tauri v2 Desktop Shell)"]
        Main["main.rs -> lib.rs<br/>App Builder & Command Registry"]
        State["state.rs<br/>AppState (AtomicU64 + Recent Sessions)"]
        Cmds["commands/text_diff.rs<br/>diff_text_files_cmd, diff_text_strings_cmd, copy_text_hunk_cmd, save_text_file_cmd"]
        Main --> State
        Main --> Cmds
        Cmds --> State
    end

    subgraph Workspace["crates/ (Pure Rust Engine Crates)"]
        Core["comparepp-core<br/>Errors, DTOs, Sniffer"]
        Diff["comparepp-diff<br/>encoding.rs, diff2way.rs, lib.rs"]
        Cli["comparepp-cli<br/>comparepp diff subcommand"]

        Diff --> Core
        Cli --> Core
        Cli --> Diff
    end

    Cmds --> Diff
```

### Milestone 2 Sequence Diagram: End-to-End Text Diff, Hunk Copy & Save Flow

```mermaid
sequenceDiagram
    participant User
    participant React as TextCompareView.tsx
    participant Client as api/tauri.ts
    participant Tauri as src-tauri/commands/text_diff.rs
    participant Engine as comparepp-diff (encoding/diff2way)

    User->>React: Opens file pair from FolderCompareView double-click
    React->>Client: diffTextFiles(leftPath, rightPath, options)
    Client->>Tauri: invoke("diff_text_files_cmd", { leftPath, rightPath, options })
    Tauri->>Engine: diff_files(left_path, right_path, &options)
    Engine-->>Tauri: TextDiffResult (Rows, Hunks, Profiles, Encodings)
    Tauri-->>Client: JSON TextDiffResult
    Client-->>React: Typed TextDiffResult
    React-->>User: Renders Side-by-Side Synchronized Panes with Inline Highlighting
    
    User->>React: Clicks "Copy Hunk" (Left -> Right or Right -> Left)
    React->>Client: copyTextHunk(leftText, rightText, hunkId, direction, options)
    Client->>Tauri: invoke("copy_text_hunk_cmd", { leftText, rightText, hunkId, direction, options })
    Tauri->>Engine: copy_hunk(left, right, hunkId, direction, &options)
    Engine-->>Tauri: (new_left, new_right)
    Tauri-->>Client: Updated texts
    Client-->>React: Re-renders diff state & marks dirty
    
    User->>React: Clicks "Save" (with EOL selection)
    React->>Client: saveTextFile(path, content, lineEnding)
    Client->>Tauri: invoke("save_text_file_cmd", { path, content, lineEnding })
    Tauri->>Engine: save_text_file(path, content, lineEnding)
    Engine-->>Tauri: Ok(())
    Tauri-->>Client: Success
    React-->>User: Displays Save Success Notification
```

---

## 2. Module Index

| Module | Path | Language / Role | Deep-Dive Documentation |
| :--- | :--- | :--- | :--- |
| **Core Engine** | `crates/comparepp-core` | Rust library — shared types, errors, binary/text sniffing | [comparepp-core.md](./modules/comparepp-core.md) |
| **Folder Engine** | `crates/comparepp-folder` | Rust library — scanner, compare rules, sync planner & execution | [comparepp-folder.md](./modules/comparepp-folder.md) |
| **Text Diff Engine** | `crates/comparepp-diff` | Rust library — 2-way Myers diff, encoding decoding, inline spans | [comparepp-diff.md](./modules/comparepp-diff.md) |
| **Binary / Hex Engine** | `crates/comparepp-binary` | Rust library — paged binary DTOs, endian decoder, window diff | [comparepp-binary.md](./modules/comparepp-binary.md) |
| **CLI Binary** | `crates/comparepp-cli` | Rust binary — terminal `folder` and `diff` subcommands | [comparepp-cli.md](./modules/comparepp-cli.md) |
| **Desktop Shell** | `src-tauri` | Rust + Tauri v2 — folder & text diff IPC commands | [src-tauri.md](./modules/src-tauri.md) |
| **Frontend UI** | `ui` | TypeScript + React + Vite — `FolderCompareView`, `TextCompareView`, workspace Zustand store | [ui.md](./modules/ui.md) |

---

## 3. Rust Learning Companion (Concepts Introduced in Milestone 2)

1. **Myers Difference Algorithm (`similar` crate):**
   In `crates/comparepp-diff/src/diff2way.rs`, the `similar` crate provides efficient O(ND) Myers diffing for slices and characters. This enables precise identification of equal lines, insertions, deletions, and replacements across synchronized panes.
2. **Robust Character Encoding & BOM Decoding (`encoding_rs`):**
   Real-world files frequently use UTF-8 (with or without BOM), UTF-16 LE/BE, or legacy Windows-1252 encodings. `crates/comparepp-diff/src/encoding.rs` uses `encoding_rs` to inspect Byte Order Marks (BOMs), decode byte streams, and gracefully fall back to Windows-1252 if strict UTF-8 decoding fails.
3. **UTF-8 Character-Boundary Safety (`InlineSpan` & `similar::TextDiff`):**
   Slicing multi-byte UTF-8 strings (such as emojis or CJK characters) by byte index can cause runtime panics in Rust. `compute_inline_spans` leverages `similar::TextDiff::from_chars()` to compute character index spans safely without risking invalid UTF-8 char boundaries.
4. **Line Ending Normalization & Preservation (`save_text_file`):**
   Files may use CRLF (`\r\n`), LF (`\n`), or CR (`\r`). `normalize_line_endings` and `save_text_file` allow saving edited documents while strictly preserving or converting user-selected line ending styles.
5. **Bidirectional Hunk Synchronization (`copy_hunk`):**
   `copy_hunk` computes the active diff, locates the target hunk by ID, copies text lines between left and right buffers in the requested direction, and reconstructs strings with correct EOL separators.
