# Milestone 7 — Live Editable Text Panes, Scratchpad Compare & Manual Alignment

> **Scope:** Milestone 7 resolves and upgrades **`QoL-003`** from Milestone 6 by replacing the read-only diff table in `TextCompareView` with dual always-editable **CodeMirror 6** panes (`DiffCodeMirrorPane.tsx`), debounced on-the-fly comparison (`160 ms` + monotonic request IDs), fileless **Scratchpad & Mixed-Mode Paste Compare** with native **Save As…** (`pick_save_path_cmd` via `rfd`), and **User-Adjustable Text Alignment (Manual Sync Anchors)** powered by segmented anchored diffing in `comparepp-diff` (`AlignmentAnchor`, `normalize_anchors`, `preserve_trailing_empty_line`) and automatic CodeMirror `ChangeDesc` anchor-drift tracking (`anchorUtils.ts`).

---

## 1. Overall System Architecture (Milestone 7)

Milestone 7 brings true interactive text editing and manual line-alignment anchoring to ComparePP without introducing any heavy streaming protocol—leveraging Rust's fast Myers segment diffing paired with virtualized CodeMirror 6 block spacer widgets (`StateField` decorations) and synchronized scrolling.

```mermaid
flowchart TB
    subgraph UI["ui/ (React 19 + TypeScript + CodeMirror 6 + Vite + Tailwind v4)"]
        TextView["TextCompareView.tsx<br/>Live Debounced Re-Diff (160ms) + Scratchpad + Two-Click Align + Undo/Redo"]
        CMPane["DiffCodeMirrorPane.tsx<br/>Dual CodeMirror 6 Panes + StateField Spacers + Align/Hunk Gutters + Sync Scroll"]
        AnchorUtils["anchorUtils.ts<br/>normalizeAnchors, upsertAnchor, mapAnchorsThroughChanges, computeSideDiffLayout"]
        Api["api/tauri.ts<br/>diffTextStrings (anchored), copyTextHunk, pickSavePath + Anchored LCS Preview Mock"]
        TextView --> CMPane
        TextView --> AnchorUtils
        TextView --> Api
        Api -->|"invoke"| Tauri
    end

    subgraph Tauri["src-tauri/ (Tauri v2 Desktop Shell)"]
        SystemCmd["commands/system.rs<br/>pick_path_cmd + pick_save_path_cmd (rfd::FileDialog::save_file)"]
        TextCmd["commands/text_diff.rs<br/>diff_text_files_cmd, diff_text_strings_cmd, copy_text_hunk_cmd, save_text_file_cmd"]
        Lib["lib.rs<br/>Registers pick_save_path_cmd + all engine IPC commands"]
        Lib --> SystemCmd
        Lib --> TextCmd
    end

    subgraph Workspace["crates/ (Pure Rust Engine Crates)"]
        Diff["comparepp-diff<br/>AlignmentAnchor, normalize_anchors, segmented diff_text, preserve_trailing_empty_line, anchored copy_hunk"]
        Cli["comparepp-cli<br/>Compatible TextDiffOptions (..Default::default())"]
        Core["comparepp-core<br/>LineEnding, ContentKind, Errors, Config"]
        Diff --> Core
        Cli --> Diff
    end

    TextCmd --> Diff
```

### Milestone 7 Sequence Diagram: Live Editing, Anchor Drift & Manual Alignment Pinning

```mermaid
sequenceDiagram
    participant User
    participant CM as DiffCodeMirrorPane (Left/Right)
    participant View as TextCompareView + anchorUtils
    participant API as api/tauri.ts
    participant Rust as comparepp-diff (diff_text)

    Note over User,Rust: Flow A — Live Typing / Pasting (Scratchpad or Loaded Files)
    User->>CM: Types or pastes text in Left pane
    CM->>View: onDocChange(newText, startDoc, newDoc, changes)
    View->>View: mapAnchorsThroughChanges() shifts/prunes pinned anchors
    View->>View: Debounce 160ms + increment monotonic requestSeq
    View->>API: diffTextStrings(left, right, { anchors, preserveTrailingEmptyLine: true })
    API->>Rust: invoke("diff_text_strings_cmd", ...)
    Rust->>Rust: normalize_anchors() -> partition slices -> diff_segment() + pinned rows
    Rust-->>API: TextDiffResult (rows with isAnchor, inlineSpans, hunks)
    API-->>View: Apply only if requestSeq is latest
    View->>CM: computeSideDiffLayout() -> StateEffect updates line highlights, inline spans & block spacers

    Note over User,Rust: Flow B — Two-Click Manual Alignment Pinning
    User->>CM: Clicks gutter pin (○) on Left line 12
    CM->>View: onAlignClick("left", 12) -> enters Pending Align banner
    User->>CM: Clicks Right line 18 (or gutter pin)
    CM->>View: onAlignClick("right", 18)
    View->>View: upsertAnchor({ leftLine: 12, rightLine: 18 }) drops crossing pins & pushes Undo snapshot
    View->>API: Immediate diffTextStrings() (0ms debounce)
    API->>Rust: Re-diffs segments before & after (12, 18) independently
    Rust-->>View: Updated aligned rows with isAnchor: true at (12, 18)

    Note over User,Rust: Flow C — Saving an Untitled Scratchpad Buffer
    User->>View: Clicks "Save Left As"
    View->>API: pickSavePath("Save Left File As", "left.txt")
    API->>Rust: invoke("pick_save_path_cmd") -> rfd::FileDialog::save_file()
    Rust-->>View: Chosen file path
    View->>API: saveTextFile(path, content, lineEnding)
```

---

## 2. Module Index

| Module | Path | Milestone 7 Changes | Deep-Dive Documentation |
| :--- | :--- | :--- | :--- |
| **Text & Merge Engine** | `crates/comparepp-diff` | `AlignmentAnchor`, `normalize_anchors`, `preserve_trailing_empty_line`, `AlignedRow::is_anchor`, segmented anchored `diff_text`, anchor-aware `copy_hunk`, 5 new unit tests | [comparepp-diff.md](./modules/comparepp-diff.md) |
| **CLI Binary** | `crates/comparepp-cli` | Updated `TextDiffOptions` struct literal with `..Default::default()` for forward compatibility | [comparepp-cli.md](./modules/comparepp-cli.md) |
| **Desktop Shell** | `src-tauri` | Added `pick_save_path_cmd` (`rfd::FileDialog::save_file`) in `commands/system.rs` and registered in `lib.rs`; existing text diff IPC passes anchors transparently | [src-tauri.md](./modules/src-tauri.md) |
| **Frontend UI** | `ui` | Added CodeMirror 6 (`DiffCodeMirrorPane.tsx`), `anchorUtils.ts` + tests, upgraded `TextCompareView.tsx` + tests, anchored LCS browser mock in `tauri.ts`, diff CSS in `index.css` | [ui.md](./modules/ui.md) |

---

## 3. Milestone 7 Highlights & Delivered Capabilities

1. **Resolves & Upgrades `QoL-003` (Always-Editable Dual CodeMirror 6 Panes):**
   Replaces the read-only `<div>` table in `TextCompareView.tsx` with dual synchronized **CodeMirror 6** (`EditorView`) instances providing native multi-line selection, copy/paste, Tab indentation, search (`Ctrl+F`), syntax highlighting (JS/TS, Rust, JSON, Markdown), Dark/Light theme adaptation, and built-in viewport virtualization.
2. **On-the-Fly Live Comparison Without Flicker:**
   Debounces edits (`160 ms`) and tracks a monotonic `requestSeqRef` so out-of-order async IPC results are safely discarded. Existing CodeMirror decorations smoothly map across keystrokes (`deco.map(tr.changes)`) during the debounce window until the fresh diff arrives.
3. **Fileless Scratchpad & Mixed-Mode Paste Compare + Save As:**
   Both panes start mounted and editable with zero files loaded (`Untitled (Scratchpad)`). Users can paste directly into both panes—or load a file on one side and paste on the other—and persist unsaved scratchpads via `pick_save_path_cmd` (`rfd::FileDialog::save_file()`) in Tauri or Blob download in browser preview.
4. **User-Adjustable Manual Alignment (Sync Anchors):**
   Users can pin any Left line to any Right line via two clicks (gutter `○` → opposite pane line/pin), click pinned `●` to unpin, press `Esc` to cancel, or click **Clear Alignments**. The Rust engine normalizes strictly monotonic non-crossing anchors and diffs each segment independently so matching restarts cleanly after every pinned line.
5. **Automatic Anchor Drift Tracking & Unified Undo/Redo:**
   `mapAnchorsThroughChanges()` uses CodeMirror's `ChangeDesc` to automatically shift pinned anchor line numbers when lines are inserted or deleted above them, and removes an anchor cleanly if its pinned line is deleted. Toolbar Undo/Redo snapshots preserve `{ leftContent, rightContent, anchors }` together.
6. **Exact Line-Height Phantom Spacer Alignment & Synced Scrolling:**
   `computeSideDiffLayout()` groups missing-side rows into `SpacerBlock`s rendered via CodeMirror `StateField` block widgets (`Decoration.widget({ block: true })`, avoiding `ViewPlugin` block-decoration errors), keeping Left and Right lines horizontally aligned across synchronized vertical scrolling.
