# Module: `ui` (React + TypeScript Frontend & Folder Compare View)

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
    │   ├── tauri.ts                        # Typed IPC client (compareFolders, planFolderSync, executeFolderSync) + browser mocks
    │   └── tauri.test.ts                   # Vitest unit tests (6 tests)
    ├── store/
    │   └── workspaceStore.ts               # Zustand multi-tab state
    └── views/
        ├── HomeView.tsx                    # Launcher & IPC playground
        └── FolderCompare
            └── FolderCompareView.tsx       # Milestone 1 Folder Compare & Sync interface
```

---

## 2. Milestone 1 Frontend Components & API

### 2.1 `views/FolderCompare/FolderCompareView.tsx`
- Interactive left and right folder root path inputs.
- Compare rule selector (`Metadata`, `CRC32`, `BLAKE3`, `BinaryByteByByte`).
- Compare button with loading spinner and instant Stop / Cancel button (`cancelFolderScan`).
- Summary counter badges for `Identical`, `Different`, `Left Only`, `Right Only`, and `Mismatches/Errors`.
- Filter tabs ("all", "diffs", "same", "orphans") and live path search query input.
- Sync preset selector (`Mirror Left → Right`, `Mirror Right → Left`, `Update Left → Right`, `Update Right → Left`).
- Dry-run sync preview modal listing actions and total payload bytes, with OS Recycle Bin ("Use Trash") checkbox and execution report.

### 2.2 `api/tauri.ts` — Typed DTOs & Browser Mocks
- Mirrors all Rust DTOs (`FolderCompareResult`, `FolderEntry`, `FolderCompareSummary`, `FolderCompareOptions`, `SyncPlan`, `SyncAction`, `SyncExecutionReport`, `SyncPreset`).
- `isTauriRuntime()` detection routes calls to Tauri IPC when running natively or provides fully functional deterministic browser mocks when developing in `npm run dev`.

### 2.3 Vitest Unit Tests (`api/tauri.test.ts` — 6 Tests)
1. `detects_non_tauri_jsdom_test_runtime_safely`
2. `returns_fallback_app_info_outside_tauri_runtime`
3. `returns_fallback_ping_response_with_caller_name`
4. `classifies_nul_containing_samples_as_binary_in_preview_mode`
5. `returns_browser_preview_mock_folder_compare_result`
6. `plans_folder_sync_correctly_in_browser_preview_mode`
