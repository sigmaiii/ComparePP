# Module: `ui` (React + TypeScript Frontend, Tab Persistence, Error Banners, Native Pickers & Live Edit Undo/Redo)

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
    ├── App.tsx                             # Multi-tab workspace shell (I-001 mounted tab persistence) + Theme toggle + Global shortcuts (`Ctrl+1..4`, `Ctrl+W`)
    ├── api/
    │   ├── tauri.ts                        # Typed IPC client + `pickPath` native dialogs + preferences & resync wrappers + mocks
    │   └── tauri.test.ts                   # Vitest unit tests (14 tests)
    ├── store/
    │   └── workspaceStore.ts               # Zustand state supporting theme mode, saved session bookmarks, and views
    └── views/
        ├── HomeView.tsx                    # Launcher, Saved Bookmarks panel, and keyboard shortcuts legend
        ├── FolderCompare
        │   └── FolderCompareView.tsx       # Folder Compare, Hex button, native browse & error banners (I-002, QoL-001)
        ├── TextCompare
        │   └── TextCompareView.tsx         # Side-by-Side Text Compare, Edit Mode, 50-entry Undo/Redo stack (`Ctrl+Z` / `Ctrl+Y`) (QoL-003, QoL-004)
        ├── HexCompare
        │   └── HexCompareView.tsx          # Side-by-Side Hex / Binary Compare, Byte Inspector & 8-byte spacing (QoL-005)
        └── MergeCompare
            └── MergeCompareView.tsx        # 4-Pane 3-way merge, native browse & conflict resolution view
```

---

## 2. Milestone 6 Frontend Features & API

### 2.1 Mounted Tab State Persistence (`I-001` in `App.tsx`)
Tabs remain mounted in the DOM (`hidden` / `block`), preserving path inputs, comparison results, scroll positions, and active states across user tab switches.

### 2.2 Dismissible Error Banners (`I-002`)
Standardized dismissible alert banners across Folder, Text, Hex/Binary, and 3-Way Merge views for clear error feedback.

### 2.3 Native OS File & Folder Pickers (`QoL-001` via `rfd`)
Integrated native file and folder dialog picking (`pickPath` in `ui/src/api/tauri.ts` wrapping `pick_path_cmd`) with Browse buttons across all comparison views.

### 2.4 Pastel Light Mode Contrast & Dark Mode (`QoL-002`)
Refined Light Mode with soft pastel surface tones and dark high-contrast text (`dark:` class synchronization on `<html>`).

### 2.5 Live Editing & Undo/Redo History (`QoL-003` & `QoL-004`)
Live editable Left/Right panes in `TextCompareView` Edit Mode paired with a 50-entry Undo/Redo history stack (`Ctrl+Z` / `Ctrl+Y`).

### 2.6 Layout Spacing & Hex Column Polish (`QoL-005`)
Increased pane gaps and 8-byte hex column spacing in `HexCompareView` and comparison interfaces.

### 2.7 Vitest Unit Tests (`api/tauri.test.ts` — 14 Tests)
Comprehensive unit tests covering Tauri detection, app info, ping, binary sniffing, folder compare/sync, text diffing, binary diff/page reading, 3-way merge, preferences persistence, and resync binary sample.
