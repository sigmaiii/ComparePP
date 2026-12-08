# Module: `ui` (React + TypeScript Frontend & 3-Way Merge View)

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
    ├── App.tsx                             # Multi-tab workspace shell with merge tab routing
    ├── api/
    │   ├── tauri.ts                        # Typed IPC client (folder, text, binary, 3-way merge DTOs & browser mocks)
    │   └── tauri.test.ts                   # Vitest unit tests (12 tests)
    ├── store/
    │   └── workspaceStore.ts               # Zustand multi-tab state supporting folder, text, binary, and merge views
    └── views/
        ├── HomeView.tsx                    # Launcher & IPC playground
        ├── FolderCompare
        │   └── FolderCompareView.tsx       # Folder Compare & Hex button workspace integration
        ├── TextCompare
        │   └── TextCompareView.tsx         # Side-by-Side Text Compare & Editor
        ├── HexCompare
        │   └── HexCompareView.tsx          # Side-by-Side Hex / Binary Compare & Byte Inspector
        └── MergeCompare
            └── MergeCompareView.tsx        # Milestone 4 4-pane 3-way merge & conflict resolution view
```

---

## 2. Milestone 4 Frontend Components & API

### 2.1 `views/MergeCompare/MergeCompareView.tsx`
- 4-pane layout displaying Base, Local, Remote, and Merged Result panels with synchronized scrolling.
- Conflict navigation toolbar (`Prev Conflict`, `Next Conflict`) and status counters.
- Per-conflict resolution actions (`Choose Left / Local`, `Choose Right / Remote`, or manual inline editing).
- Save Merged Output action persisting resolved content to disk via Tauri IPC.

### 2.2 `App.tsx` & Workspace Routing
- Supports opening and navigating between 3-way merge tabs alongside folder, text, and hex comparison tabs.

### 2.3 `api/tauri.ts` — Typed DTOs & Browser Mocks
- Mirrors all Rust 3-way merge DTOs (`MergeRegion`, `MergeResult`, `ConflictChoice`, `MergeStatus`, `ConflictResolution`).
- Provides robust deterministic browser mocks for `mergeTextFiles`, `mergeTextStrings`, and `resolveMergeConflict` when running outside Tauri (`npm run dev`).

### 2.4 Vitest Unit Tests (`api/tauri.test.ts` — 12 Tests)
1. `detects_non_tauri_jsdom_test_runtime_safely`
2. `returns_fallback_app_info_outside_tauri_runtime`
3. `returns_fallback_ping_response_with_caller_name`
4. `classifies_nul_containing_samples_as_binary_in_preview_mode`
5. `inspects_sample_bytes_correctly_in_browser_preview_mode`
6. `returns_browser_preview_mock_folder_compare_result`
7. `plans_folder_sync_correctly_in_browser_preview_mode`
8. `diffs_text_files_correctly_in_browser_preview_mode`
9. `scans_binary_diff_correctly_in_browser_preview_mode`
10. `reads_binary_page_correctly_in_browser_preview_mode`
11. `merges_text_files_correctly_in_browser_preview_mode`
12. `resolves_merge_conflict_correctly_in_browser_preview_mode`
