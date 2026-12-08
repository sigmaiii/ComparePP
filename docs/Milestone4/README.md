# Milestone 4 — 3-Way Text Merge & Git Mergetool Integration

> **Scope:** Milestone 4 3-Way Text Merge & Git CLI Integration (`comparepp-diff` `merge3way.rs` with `MergeRegion`, `MergeResult`, `ConflictChoice`, `merge_three_way`, `merge_files`, `apply_conflict_choice`, `comparepp merge` CLI with `git mergetool` exit codes `0`/`1`, Tauri `commands/merge.rs`, and React 4-pane `MergeCompareView`).

---

## 1. Overall System Architecture (Milestone 4)

ComparePP Milestone 4 builds upon Milestone 3 by fully activating the **3-Way Merge Engine (`comparepp-diff::merge3way`)**, terminal `comparepp merge` CLI subcommand with `git mergetool` integration, Tauri 3-way merge IPC commands, and the interactive React 4-pane `MergeCompareView`.

Strict engine-UI decoupling remains core:
- `comparepp-diff` operates as a pure-Rust library with zero UI or async runtime dependencies.
- `src-tauri` exposes 3-way merge file/string operations and conflict resolution safely over Tauri IPC.
- `comparepp-cli` invokes the exact same engine functions for terminal automation and `git mergetool` workflows.

```mermaid
flowchart TB
    subgraph UI["ui/ (React 19 + TypeScript + Vite + Tailwind v4)"]
        App["App.tsx<br/>Multi-Tab Workspace Shell"]
        MergeView["views/MergeCompare/MergeCompareView.tsx<br/>4-Pane 3-Way Merge & Conflict Resolution"]
        Api["api/tauri.ts<br/>Typed IPC Client + Browser Mocks"]
        App --> MergeView
        MergeView --> Api
        Api -->|"invoke"| Tauri
    end

    subgraph Tauri["src-tauri/ (Tauri v2 Desktop Shell)"]
        Main["main.rs -> lib.rs<br/>App Builder & Command Registry"]
        State["state.rs<br/>AppState (AtomicU64 + recent_sessions)"]
        Cmds["commands/merge.rs<br/>merge_text_files_cmd, merge_text_strings_cmd, resolve_merge_conflict_cmd"]
        Main --> State
        Main --> Cmds
        Cmds --> State
    end

    subgraph Workspace["crates/ (Pure Rust Engine Crates)"]
        Core["comparepp-core<br/>Errors, DTOs"]
        Diff["comparepp-diff<br/>merge3way.rs, diff2way.rs, encoding.rs"]
        Cli["comparepp-cli<br/>comparepp merge <BASE> <LOCAL> <REMOTE> <OUTPUT>"]

        Diff --> Core
        Cli --> Core
        Cli --> Diff
    end

    Cmds --> Diff
```

### Milestone 4 Sequence Diagram: End-to-End 3-Way Merge & Git Mergetool Flow

```mermaid
sequenceDiagram
    participant User
    participant React as MergeCompareView.tsx
    participant Client as api/tauri.ts
    participant Tauri as src-tauri/commands/merge.rs
    participant Engine as comparepp-diff (merge3way.rs)

    User->>React: Opens Base, Local, Remote files for 3-way merge
    React->>Client: mergeTextFiles(basePath, localPath, remotePath)
    Client->>Tauri: invoke("merge_text_files_cmd", { basePath, localPath, remotePath })
    Tauri->>Engine: merge_files(base, local, remote)
    Engine-->>Tauri: MergeResult (Regions, Conflicts Count)
    Tauri-->>Client: JSON MergeResult
    Client-->>React: Typed MergeResult
    React-->>User: Renders 4-Pane Aligned Merge View (Base, Local, Remote, Merged Result)
    
    User->>React: Resolves conflict (Choose Left / Choose Right / Manual Edit)
    React->>Client: resolveMergeConflict(result, conflictIndex, choice)
    Client->>Tauri: invoke("resolve_merge_conflict_cmd", { result, conflictIndex, choice })
    Tauri->>Engine: apply_conflict_choice(...)
    Engine-->>Tauri: Updated MergeResult
    Tauri-->>Client: Updated MergeResult DTO
    Client-->>React: Typed Updated MergeResult
    
    User->>React: Clicks "Save Merged Output"
    React->>Client: saveTextFile(outputPath, mergedContent)
    Client->>Tauri: invoke("save_text_file", ...)
    Tauri->>Engine: save_text_file
    Engine-->>Tauri: Ok(())
    Tauri-->>Client: Success
    React-->>User: Success notification & merged file persisted
```

---

## 2. Module Index

| Module | Path | Language / Role | Deep-Dive Documentation |
| :--- | :--- | :--- | :--- |
| **Core Engine** | `crates/comparepp-core` | Rust library — shared types, errors, binary/text sniffing | [comparepp-core.md](./modules/comparepp-core.md) |
| **Folder Engine** | `crates/comparepp-folder` | Rust library — scanner, compare rules, sync planner & execution | [comparepp-folder.md](./modules/comparepp-folder.md) |
| **Text & Merge Engine** | `crates/comparepp-diff` | Rust library — 2-way Myers diff, encoding decoding, 3-way merge engine (`merge3way.rs`) | [comparepp-diff.md](./modules/comparepp-diff.md) |
| **Binary / Hex Engine** | `crates/comparepp-binary` | Rust library — paged binary reader, streaming 64KB diff scanner, atomic patcher | [comparepp-binary.md](./modules/comparepp-binary.md) |
| **CLI Binary** | `crates/comparepp-cli` | Rust binary — terminal `folder`, `diff`, `diff --binary`, and `merge` (`git mergetool` integration) | [comparepp-cli.md](./modules/comparepp-cli.md) |
| **Desktop Shell** | `src-tauri` | Rust + Tauri v2 — folder, text, binary, and 3-way merge IPC commands | [src-tauri.md](./modules/src-tauri.md) |
| **Frontend UI** | `ui` | TypeScript + React + Vite — `FolderCompareView`, `HexCompareView`, `MergeCompareView` | [ui.md](./modules/ui.md) |

---

## 3. Rust Learning Companion (Concepts Introduced in Milestone 4)

1. **3-Way Region Alignment & Truth Table (`merge3way.rs`):**
   In `crates/comparepp-diff/src/merge3way.rs`, `merge_three_way` compares Base against Local and Base against Remote using line-based diff chunks. It correlates matching base spans to detect non-conflicting unilateral changes, identical concurrent edits, and conflicting overlapping changes.
2. **`ExitCode` Contracts for Git Integration (`comparepp-cli merge`):**
   `comparepp merge` implements the exact exit code contract required by Git's external merge tools (`git mergetool`): exits with `ExitCode::SUCCESS` (`0`) when merge succeeds without unresolved conflicts or errors, and `ExitCode::FAILURE` (`1`) when conflicts remain unresolved or I/O fails.
3. **Immutable State Transforms (`ConflictChoice` & `apply_conflict_choice`):**
   Conflict resolutions in `merge3way.rs` treat `MergeResult` as an immutable data structure, producing updated state instances via pure functions (`apply_conflict_choice`) rather than mutable in-place buffer mutations, ensuring predictable state management in both CLI and Tauri/React backends.
4. **Git Mergetool Configuration Pattern:**
   Enabling `comparepp` as a git merge driver and mergetool in `.gitconfig`:
   ```ini
   [mergetool "comparepp"]
       cmd = comparepp merge "$BASE" "$LOCAL" "$REMOTE" "$MERGED"
       trustExitCode = true
   [merge]
       tool = comparepp
   ```
