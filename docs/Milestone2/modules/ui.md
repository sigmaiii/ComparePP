# Module: `ui` (React + TypeScript Frontend & Text Compare View)

- **Path:** `ui/`
- **Stack:** React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, Zustand 5, Lucide Icons, Vitest 3

---

## 1. Module Structure

```text
ui/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── index.html
└── src/
    ├── main.tsx
    ├── index.css
    ├── App.tsx                             # Multi-tab workspace shell
    ├── api/
    │   ├── tauri.ts                        # Typed IPC client (folder compare, text diff, hunk copy, save) + browser mocks
    │   └── tauri.test.ts                   # Vitest unit tests (8 tests)
    ├── store/
    │   └── workspaceStore.ts               # Zustand multi-tab state with leftPath/rightPath support
    └── views/
        ├── HomeView.tsx                    # Launcher & IPC playground
        ├── FolderCompare
        │   └── FolderCompareView.tsx       # Milestone 1 Folder Compare & double-click navigation
        └── TextCompare
            └── TextCompareView.tsx         # Milestone 2 Side-by-Side Text Compare & Editor
```

---

## 2. Milestone 2 Frontend Components & API

### 2.1 `views/TextCompare/TextCompareView.tsx`
- Side-by-side synchronized text comparison panes with line numbers, diff status highlighting (`equal`, `insert`, `delete`, `replace`), and intra-line character spans.
- Diff options toggles (`Ignore Whitespace`, `Ignore Case`, `Ignore Line Endings`).
- Hunk navigation and bidirectional copy buttons ("Copy Left → Right", "Copy Right → Left").
- Document profile indicators (encoding name and detected line ending style).
- Inline text editing and save modal with EOL selector (`LF`, `CRLF`, `CR`).

### 2.2 `store/workspaceStore.ts`
- Multi-tab workspace management supporting `"folder"`, `"text"`, `"binary"`, and `"merge"` session kinds.
- Tab creation passing optional `leftPath` and `rightPath` parameters.

### 2.3 `views/FolderCompare/FolderCompareView.tsx` — Double-Click Integration
- Double-clicking any differing or modified file entry in the folder comparison tree automatically opens a new `TextCompareView` tab pre-populated with `leftPath` and `rightPath`.

### 2.4 `api/tauri.ts` — Typed DTOs & Browser Mocks
- Mirrors all Rust text diff DTOs (`TextDiffResult`, `AlignedRow`, `DiffHunk`, `InlineSpan`, `DocumentProfile`, `TextDiffOptions`, `CopyDirection`).
- Provides deterministic browser mocks when developing outside the Tauri desktop environment (`npm run dev`).

### 2.5 Vitest Unit Tests (`api/tauri.test.ts` — 8 Tests)
1. `detects_non_tauri_jsdom_test_runtime_safely`
2. `returns_fallback_app_info_outside_tauri_runtime`
3. `returns_fallback_ping_response_with_caller_name`
4. `classifies_nul_containing_samples_as_binary_in_preview_mode`
5. `returns_browser_preview_mock_folder_compare_result`
6. `plans_folder_sync_correctly_in_browser_preview_mode`
7. `diffs_text_files_correctly_in_browser_preview_mode`
8. `diffs_text_strings_correctly_in_browser_preview_mode`
