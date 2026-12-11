# Module: `ui` (Milestone 7 CodeMirror 6 Dual Live Editors, Scratchpad & Manual Alignment)

- **Path:** `ui/`
- **Stack:** React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, Zustand 5, **CodeMirror 6** (`@codemirror/state`, `@codemirror/view`, `@codemirror/commands`, `@codemirror/search`, `@codemirror/language`, `@codemirror/lang-{javascript,json,rust,markdown}`), Lucide Icons, Vitest 3

---

## 1. Module Structure (Text Compare & IPC)

```text
ui/src/
├── index.css                                      # Dark & Pastel Light CodeMirror 6 diff line, inline, spacer, and gutter CSS
├── api/
│   ├── tauri.ts                                   # AlignmentAnchor, preserveTrailingEmptyLine, isAnchor, pickSavePath, anchored LCS preview mock
│   └── tauri.test.ts                              # Vitest IPC & preview mock suite (15 tests)
└── views/TextCompare/
    ├── anchorUtils.ts                             # Pure anchor normalization, upsert, removal, ChangeDesc drift mapping & SideDiffLayout builder
    ├── anchorUtils.test.ts                        # Vitest pure utility suite with real CodeMirror EditorState/ChangeDesc (8 tests)
    ├── DiffCodeMirrorPane.tsx                     # Reusable CodeMirror 6 diff pane with StateField decorations, block spacers & custom gutters
    ├── TextCompareView.tsx                        # Always-editable dual panes, 160ms debounced live diff, scratchpad, Save-As, two-click align & Undo/Redo
    └── TextCompareView.test.tsx                   # Vitest + Testing Library component suite (3 tests)
```

---

## 2. Key Milestone 7 Design Details

### 2.1 `DiffCodeMirrorPane.tsx` (CodeMirror 6 Architecture)
- **`StateField` Block Decorations:** Diff line backgrounds, inline character marks (`Decoration.mark`), and phantom alignment gap spacers (`Decoration.widget({ block: true })`) are managed inside a `StateField<DecorationSet>` (`diffDecorationsField`) provided via `EditorView.decorations.from(field)`. This avoids CodeMirror 6's `ViewPlugin` restriction on block decorations and smoothly preserves decorations via `deco.map(tr.changes)` while typing between debounced diffs.
- **Custom Gutters:**
  - **Align Pin Gutter (`cm-diff-align-gutter`):** Shows `○` (hoverable), `◎` (selected source line in pending mode), `⌖` (target pane hint), and `●` (pinned anchor — click to unpin).
  - **Hunk Copy Gutter (`cm-diff-hunk-gutter`):** Renders `→` (Left pane) or `←` (Right pane) directly on each diff hunk's anchor line.
- **Dynamic Compartments:** Automatically switches Dark / Pastel Light theme (`themeCompartment`) via `useWorkspaceStore` and selects syntax highlighting (`languageCompartment`) based on file extension (`.ts/.tsx/.js/.jsx`, `.rs`, `.json`, `.md`).
- **Synchronized Vertical Scrolling:** Exposes `DiffCodeMirrorPaneHandle` (`setScrollTop`, `scrollToLine`, `getLineCount`, `focus`) with a `requestAnimationFrame` re-entrancy guard.

### 2.2 `anchorUtils.ts` (Anchor Drift & Spacer Computation)
- `normalizeAnchors` & `upsertAnchor`: Keep anchors 1-based, in-bounds, sorted, and strictly monotonic non-crossing (automatically replacing conflicting anchors on pin).
- `mapAnchorsThroughChanges`: Maps pinned lines across CodeMirror `ChangeDesc` transactions so inserts/deletes above a pinned line shift its line number automatically, while deleting the pinned line itself cleanly removes the anchor.
- `computeSideDiffLayout`: Translates `AlignedRow[]` + `DiffHunk[]` into per-side line classes, pinned line sets, inline spans, grouped `SpacerBlock[]` (`afterLine: 0` for leading gaps, `afterLine: N` for middle/trailing gaps), and per-hunk gutter markers.

### 2.3 `TextCompareView.tsx` (Live Workflow & Scratchpad)
- **Always-Mounted Dual Editors:** Replaces the read-only grid and `editMode` toggle (`QoL-003`), allowing immediate pasting/typing on either or both sides without loading files.
- **Debounced On-the-Fly Diffing:** Typing debounces at `160 ms`; option/anchor changes re-diff immediately (`0 ms`). A monotonic `requestSeqRef` prevents stale async responses from overwriting newer edits.
- **Save / Save As Fallback:** When a pane has no file path (`Untitled (Scratchpad)`), Save invokes `pickSavePath` (`pick_save_path_cmd` via `rfd`) in Tauri or triggers a browser Blob download in preview mode.
- **Unified Undo/Redo:** Toolbar Undo/Redo snapshots `{ leftContent, rightContent, anchors }` across hunk copies, alignment edits, and typing pauses (`800 ms` checkpoint), while leaving `Ctrl+Z` / `Ctrl+Y` inside focused `.cm-editor` panes to CodeMirror's native history.
