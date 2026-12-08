# Module: `ui` (React + TypeScript Frontend, Themes, Bookmarks & Shortcuts)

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
    ├── App.tsx                             # Multi-tab workspace shell + Theme toggle + Global keyboard shortcuts (`Ctrl+1..4`, `Ctrl+W`)
    ├── api/
    │   ├── tauri.ts                        # Typed IPC client + preferences & resync wrappers + browser mocks
    │   └── tauri.test.ts                   # Vitest unit tests (14 tests)
    ├── store/
    │   └── workspaceStore.ts               # Zustand state supporting theme mode, saved session bookmarks, and views
    └── views/
        ├── HomeView.tsx                    # Launcher, Saved Bookmarks panel, and keyboard shortcuts legend
        ├── FolderCompare
        │   └── FolderCompareView.tsx       # Folder Compare & Hex button workspace integration
        ├── TextCompare
        │   └── TextCompareView.tsx         # Side-by-Side Text Compare & Editor
        ├── HexCompare
        │   └── HexCompareView.tsx          # Side-by-Side Hex / Binary Compare & Byte Inspector
        └── MergeCompare
            └── MergeCompareView.tsx        # 4-Pane 3-way merge & conflict resolution view
```

---

## 2. Milestone 5 Frontend Features & API

### 2.1 Theme Toggle & Styling (`App.tsx`)
- Reactive Dark (`bg-slate-950 text-slate-100`) and Light (`bg-slate-50 text-slate-900`) theme switching persisted via `savePreferences`.
- Compact Sun/Moon theme toggle button in the top tab bar.

### 2.2 Saved Bookmarks & Quick Launch (`HomeView.tsx`)
- Saved Bookmarks panel allowing users to bookmark active comparison sessions, quick-launch them in a new tab with one click, or delete them.

### 2.3 Global Keyboard Shortcuts (`App.tsx` & `HomeView.tsx`)
- `Ctrl+1`: Open Folder Compare tab.
- `Ctrl+2`: Open Text Compare tab.
- `Ctrl+3`: Open Hex Compare tab.
- `Ctrl+4`: Open 3-Way Merge tab.
- `Ctrl+W`: Close active non-home tab.

### 2.4 Vitest Unit Tests (`api/tauri.test.ts` — 14 Tests)
Includes comprehensive unit tests covering Tauri detection, app info, ping, binary sniffing, folder compare/sync, text diffing, binary diff/page reading, 3-way merge, preferences persistence, and resync binary sample.
