# Module: `ui` (React + TypeScript Frontend & Hex Compare View)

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
    │   ├── tauri.ts                        # Typed IPC client (folder compare, text diff, binary hex diff, inspect, patch) + browser mocks
    │   └── tauri.test.ts                   # Vitest unit tests (10 tests)
    ├── store/
    │   └── workspaceStore.ts               # Zustand multi-tab state supporting folder, text, and binary views
    └── views/
        ├── HomeView.tsx                    # Launcher & IPC playground
        ├── FolderCompare
        │   └── FolderCompareView.tsx       # Folder Compare & Hex button workspace integration
        ├── TextCompare
        │   └── TextCompareView.tsx         # Side-by-Side Text Compare & Editor
        └── HexCompare
            └── HexCompareView.tsx          # Milestone 3 Side-by-Side Hex / Binary Compare & Byte Inspector
```

---

## 2. Milestone 3 Frontend Components & API

### 2.1 `views/HexCompare/HexCompareView.tsx`
- Side-by-side synchronized hex/ASCII grids rendering 16 bytes per row with scrollable offset pagination (`256` byte pages).
- Highlighted differing bytes and diff range navigation (`Prev Diff`, `Next Diff`).
- Go-to offset hex/decimal jumping toolbar.
- Real-time Byte Inspector sidebar supporting Little and Big Endianness and multi-type decoding (`u8`, `i8`, `u16`, `i16`, `u32`, `i32`, `u64`, `i64`, `f32`, `f64`).
- Range Copy action (`Copy Range` Left ↔ Right) invoking atomic backend patching.

### 2.2 `views/FolderCompare/FolderCompareView.tsx` — Hex Button Integration
- Folder comparison tree includes a direct Hex compare button allowing users to launch a `HexCompareView` tab for binary file pairs.

### 2.3 `api/tauri.ts` — Typed DTOs & Browser Mocks
- Mirrors all Rust binary diff DTOs (`ByteRange`, `BinaryPageRequest`, `BinaryPage`, `BinaryDiffSummary`, `ByteInspection`, `Endianness`).
- Provides robust deterministic browser mocks for binary scanning, page reading, byte inspection, and range patching when developing outside Tauri (`npm run dev`).

### 2.4 Vitest Unit Tests (`api/tauri.test.ts` — 10 Tests)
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
