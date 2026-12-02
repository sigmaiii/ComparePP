# Module: `ui` (React + TypeScript + Vite Frontend)

- **Path:** `ui/`
- **Stack:** React 19, TypeScript 5.8 (strict mode), Vite 6, Tailwind CSS v4, Zustand 5, Lucide Icons, Vitest 3

---

## 1. Module Structure

```text
ui/
├── package.json                # Scripts (`dev`, `build`, `test`, `tauri`) & dependencies
├── tsconfig.json               # Strict TS config with `@/*` -> `src/*` path alias
├── tsconfig.node.json          # TS config for `vite.config.ts`
├── vite.config.ts              # React + Tailwind v4 plugins, `@` alias, port 1420, Vitest jsdom
├── index.html                  # Dark-mode root shell
└── src/
    ├── main.tsx                # React 19 `createRoot` mount
    ├── index.css               # Tailwind v4 import + monospace/UI font variables
    ├── App.tsx                 # Top-level multi-tab workspace shell
    ├── api/
    │   ├── tauri.ts            # Typed wrappers over `@tauri-apps/api/core::invoke`
    │   └── tauri.test.ts       # Vitest unit tests for IPC wrappers & preview fallback
    ├── store/
    │   └── workspaceStore.ts   # Zustand multi-tab state (open, switch, close)
    └── views/
        └── HomeView.tsx        # Session launcher cards + live Rust IPC Diagnostics Playground
```

---

## 2. Main Flows

### 2.1 Multi-Tab Workspace Flow (`App.tsx` + `workspaceStore.ts`)
Unlike web apps where navigating between pages destroys component state, ComparePP keeps a persistent tab bar managed by Zustand:
1. The `home` tab is pinned and cannot be closed.
2. Clicking any of the four launcher cards (**Folder Compare**, **Text Compare**, **Hex / Binary Compare**, **3-Way Merge**) appends a new `WorkspaceTab` and switches `activeTabId` to it.
3. Closing an active tab cleanly selects the previous open tab (falling back to `home`).
4. In Milestones 1–4, each tab will retain its own scroll offsets, active diff filters, and unsaved edit buffers inside per-tab Zustand slices.

### 2.2 Dual-Mode Typed IPC Client (`src/api/tauri.ts`)
All TypeScript interfaces (`AppInfo`, `PingResponse`, `SniffResponse`, `ByteInspection`, `Endianness`) mirror the Rust `#[serde(rename_all = "camelCase")]` structs 1:1.

```mermaid
flowchart LR
    Call["UI calls sniffSample(bytes)"] --> Check{"isTauriRuntime()?<br/>('__TAURI_INTERNALS__' in window)"}
    Check -- Yes --> Real["invoke('sniff_sample', { bytes })<br/>-> Rust comparepp-core"]
    Check -- No --> Mock["Deterministic browser/Vitest fallback"]
```

Checking `isTauriRuntime()` keeps pure browser UI development (`npm run dev`) and headless Vitest unit tests working smoothly even outside the native Tauri WebView, while automatically routing to live Rust IPC whenever running inside `ComparePP`.
