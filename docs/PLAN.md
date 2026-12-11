# ComparePP — Architecture & Implementation Plan

> **Goal:** Build a fast, cross-platform desktop file and folder comparison tool featuring side-by-side text diffing, recursive folder comparison (including binary checks and sync), a side-by-side hex/binary diff viewer, 3-way merge, and Git CLI integration.
>
> **Learning Objective:** This project uses **Rust + Tauri v2 (React/TypeScript)** and is structured intentionally to serve as a hands-on guide to learning Rust—starting with pure, isolated Rust library code before wiring up the desktop UI.

---

## 1. Core Feature Scope

| Capability | Description |
| :--- | :--- |
| **Folder Compare** | Side-by-side recursive tree view comparing two directories using selectable rules: *Metadata* (size/timestamp), *Fast Hash/CRC*, *Byte-by-Byte Binary*, or *Text Rules*. Includes filters, live scan progress, and safe sync actions (copy, update, mirror, delete orphans) with dry-run preview. |
| **Side-by-Side Text Compare** | Synchronized two-pane text diff with syntax highlighting, line-level + inline word/character diffs, collapsible unchanged sections, jump to next/previous difference, hunk copy (`→` / `←`), inline editing, and encoding/line-ending preservation (`LF`/`CRLF`). |
| **Hex / Binary Compare** | Side-by-side hex + ASCII viewer capable of opening large binary files via paged/windowed reads. Highlights differing bytes, supports jumping between diff blocks, shows a data-type inspector (`u8`–`u64`, `f32`/`f64`, LE/BE), and supports byte-level comparison & patching. |
| **3-Way Merge** | Four-pane layout (*Left / Base / Right* on top, *Merged Output* on bottom) with automatic resolution of non-conflicting changes and interactive conflict resolution (*Take Left*, *Take Right*, *Take Both*, manual edit). |
| **Git & CLI Integration** | Companion CLI (`comparepp`) supporting `git difftool` and `git mergetool` with standard exit codes (`0` = saved/identical, `1` = differences/cancelled) and direct session launching from the terminal. |
| **Cross-Platform** | Targets **Windows** (primary dev environment), **Linux**, and **macOS** from a single codebase. |

---

## 2. Technology Stack & Architecture

### Why Rust + Tauri v2?
- **Native Engine Performance:** Directory walking, streaming binary comparisons, hashing, and diff algorithms run in compiled Rust without garbage-collection pauses.
- **Lightweight Desktop Shell:** Tauri v2 uses the OS native webview (Edge WebView2 on Windows, WebKitGTK on Linux, WKWebView on macOS), avoiding Electron's bundled Chromium overhead.
- **Clean Separation for Learning:** By placing the entire comparison engine in standalone Rust crates inside a **Cargo Workspace**, we can build and test the diffing/binary logic using `cargo test` without fighting UI complexity at the same time.

### High-Level Architecture

```mermaid
flowchart TB
    subgraph Frontend["Frontend (React + TypeScript + Vite)"]
        UI_Folder["Folder Compare View<br/>(Virtualized Tree Table)"]
        UI_Text["Text Diff / 3-Way Merge<br/>(CodeMirror 6 + Sync Scroll)"]
        UI_Hex["Hex / Binary Diff View<br/>(Virtualized Byte Grid)"]
        IPC_Client["Tauri Invoke & Event Listeners"]
        UI_Folder --> IPC_Client
        UI_Text --> IPC_Client
        UI_Hex --> IPC_Client
    end

    subgraph TauriShell["Desktop Shell (src-tauri / Rust)"]
        Commands["Tauri Commands & Streaming Channels"]
        State["Session State Manager<br/>(Open files, active scans, cancel tokens)"]
        Dialogs["Native Dialogs, Menus & File Associations"]
        IPC_Client <--> Commands
        Commands --> State
    end

    subgraph Engine["Core Engine (Pure Rust Workspace Crates)"]
        FolderEng["comparepp-folder<br/>(Parallel walk, rules, binary compare, sync)"]
        DiffEng["comparepp-diff<br/>(Text 2-way/3-way diff, inline diff, encodings)"]
        BinEng["comparepp-binary<br/>(Paged reader, byte diff, hash/CRC, inspector)"]
        State --> FolderEng
        State --> DiffEng
        State --> BinEng
    end

    subgraph CLI["CLI Binary (crates/comparepp-cli)"]
        CliMain["git difftool / mergetool & headless diff"]
        CliMain --> Engine
        CliMain -. "Launches GUI session" .-> TauriShell
    end
```

### Selected Libraries & Crates

#### Rust (Backend & Engine)
| Purpose | Crate | Why this crate? |
| :--- | :--- | :--- |
| **Desktop Shell** | `tauri` (v2) | Native windowing, IPC commands, streaming channels, dialogs, filesystem safety. |
| **Serialization** | `serde`, `serde_json` | Converts Rust `struct`s/`enum`s automatically to JSON for TypeScript. |
| **Text Diffing** | `similar` | Fast, well-maintained Myers & Patience diff algorithms with inline word/char diffing. |
| **Directory Walking** | `walkdir`, `globset` | Reliable cross-platform recursive directory traversal and glob filtering. |
| **Parallelism** | `rayon` | Data-parallel iterators for hashing and comparing files across CPU cores effortlessly. |
| **Fast Hashing / CRC** | `blake3`, `crc32fast` | Ultra-fast cryptographic & CRC32 streaming checksums for folder binary verification. |
| **Large Binary I/O** | `std::io::BufReader` + `memmap2` | Windowed/chunked reads so gigabyte-sized files don't exhaust RAM. |
| **Text Encodings** | `encoding_rs`, `chardetng` | Detects and reads UTF-8, UTF-16 LE/BE, Windows-1252, etc. accurately. |
| **Safe Deletion** | `trash` | Sends deleted files during folder sync to the OS Recycle Bin / Trash by default. |
| **Error Handling** | `thiserror` (libs), `anyhow` (app/CLI) | Idiomatic Rust error types with clear context. |
| **CLI Arguments** | `clap` (derive) | Declarative CLI parsing for `comparepp diff` / `comparepp merge`. |

#### TypeScript (Frontend)
| Purpose | Package | Why this package? |
| :--- | :--- | :--- |
| **UI Framework** | React 19 + TypeScript + Vite | Fast HMR, strict type safety matching Rust DTOs. |
| **Styling** | Tailwind CSS v4 | Rapid desktop-grade dark/light theme styling with CSS variables. |
| **Code / Text Pane** | CodeMirror 6 (`@codemirror/*`) | Lightweight, extensible editor with syntax highlighting, gutter decorations, and inline diff marks. |
| **Virtualization** | `@tanstack/react-virtual` | Renders 100,000+ folder rows or millions of hex rows at 60 FPS by only mounting visible rows. |
| **State Management** | Zustand | Minimal boilerplate for multi-tab sessions, active filters, and preferences. |
| **Icons** | `lucide-react` | Crisp, consistent iconography for folder states, merge arrows, and toolbars. |

---

## 3. Core Engine Design Details

### 3.1 Folder Comparison Engine (`comparepp-folder`)
1. **Scanning & Tree Building:**
   - Walks Left and Right root directories in parallel, building normalized relative-path maps (handling case-sensitivity differences between Windows/macOS and Linux).
   - Emits real-time progress events (files scanned, bytes compared, current path) over a Tauri `Channel` and supports instant cancellation via an `AtomicBool` token.
2. **Comparison Modes (Selectable per session):**
   - **Quick (Metadata):** Compares file size and modified timestamp (configurable tolerance, e.g., 2 seconds for FAT/exFAT or timezone offset).
   - **CRC32 / BLAKE3 Hash:** Streams file contents in 64 KB chunks to compute checksums; useful for verifying integrity across drives.
   - **Binary (Byte-by-Byte):** Opens both files with buffered readers (`64 KB` chunks), immediately short-circuits if sizes differ, and stops at the first differing byte for maximum speed.
   - **Text Rules (Optional):** Ignores line-ending differences (`CRLF` vs `LF`) or leading/trailing whitespace.
3. **Node Status Classification:**
   - `Identical`, `Different`, `LeftOnly` (orphan), `RightOnly` (orphan), `TypeMismatch` (file vs folder), `Error` (permission denied / locked file).
   - Parent folder statuses bubble up from children (e.g., a folder containing any `Different` or orphan item is marked accordingly).
4. **Folder Sync Engine:**
   - Presets: *Update Left → Right*, *Update Right → Left*, *Mirror Left → Right*, *Mirror Right → Left*.
   - **Always generates an Action Plan (Dry Run)** first showing exact copies, overwrites, and deletions before executing.
   - Deletes go to the OS Recycle Bin (`trash` crate) by default unless permanent delete is explicitly selected.

### 3.2 Side-by-Side Text Diff Engine (`comparepp-diff`)
1. **File Loading & Normalization:**
   - Detects BOM / encoding (`UTF-8`, `UTF-16`, `Latin-1`) and line ending style (`LF`, `CRLF`, `CR`), storing metadata so saving preserves original file format.
   - Automatically detects binary files (e.g., NUL byte check in the first 8 KB) and offers to open them in the **Hex/Binary Compare** view instead.
2. **Aligned Row Model:**
   - Uses `similar::TextDiff` (Myers / Patience) to produce hunks (`Equal`, `Delete`, `Insert`, `Replace`).
   - Generates aligned visual rows with virtual spacer/padding rows so both panes stay horizontally aligned line-for-line.
   - For `Replace` hunks, runs a secondary character/word-level diff to highlight exact intra-line edits.
3. **Editing & Merging:**
   - Supports copying individual hunks Left → Right or Right → Left, direct text editing, undo/redo stacks, and on-the-fly re-diffing (debounced).

### 3.3 Hex / Binary Diff Engine (`comparepp-binary`)
1. **Paged / Windowed Streaming:**
   - Never loads an entire multi-GB binary into the frontend.
   - Rust holds a handle to both files and serves requested byte ranges (e.g., `offset..offset + 4096`, 16 bytes per row = 256 rows per request) to the virtualized UI table.
2. **Comparison Strategies:**
   - **Byte-Offset Aligned (Default):** Compares byte `i` of Left with byte `i` of Right. Runs at disk speed (GB/s on SSDs) and builds a compact **Diff Map** (a `Vec<Range<u64>>` of differing byte ranges) in the background so the scrollbar minimap and *Next/Prev Diff* buttons work instantaneously.
   - **Resync / Shifted Binary Diff (Phase 4 enhancement):** Sliding-window alignment for small-to-medium binaries where bytes were inserted/deleted, preventing cascading mismatches.
3. **Viewer Features:**
   - Synchronized offset column (`0x00000000`), 16-byte hex grid (configurable 8/16/32 bytes per row), and ASCII preview column for both Left and Right.
   - **Byte Inspector:** Displays the byte(s) under the cursor as `int8/uint8`, `int16/uint16`, `int32/uint32`, `int64/uint64`, `float32`, `float64` (toggleable Little Endian / Big Endian).
   - **Binary Editing / Copy:** Copy differing byte ranges Left ↔ Right and save to disk safely (write to temp file + atomic rename).

### 3.4 3-Way Merge & Git CLI (`comparepp-diff` + `comparepp-cli`)
- **3-Way Diff Algorithm:** Computes diffs `Base → Left` and `Base → Right`, partitions into aligned regions:
  - Unchanged in both → auto-take Base.
  - Changed only in Left → auto-take Left.
  - Changed only in Right → auto-take Right.
  - Changed identically in both → auto-take either.
  - Changed differently in both → mark as **Conflict** requiring user resolution.
- **Git Config Integration:**
  ```ini
  [diff]
      tool = comparepp
  [difftool "comparepp"]
      cmd = comparepp diff "$LOCAL" "$REMOTE"
  [merge]
      tool = comparepp
  [mergetool "comparepp"]
      cmd = comparepp merge "$BASE" "$LOCAL" "$REMOTE" "$MERGED"
      trustExitCode = true
  ```

---

## 4. Proposed Repository Structure

```text
ComparePP/
├── Cargo.toml                    # Cargo Workspace root (defines all Rust crates)
├── docs/
│   └── PLAN.md                   # This plan document
├── crates/
│   ├── comparepp-core/           # Shared types, errors, encoding & binary detection
│   ├── comparepp-folder/         # Directory walker, comparison rules, binary checker, sync
│   ├── comparepp-diff/           # 2-way & 3-way text diffing, inline diff, hunk actions
│   ├── comparepp-binary/         # Paged binary reader, diff map builder, hex/inspector logic
│   └── comparepp-cli/            # CLI executable for terminal & Git difftool/mergetool
├── src-tauri/                    # Tauri v2 desktop application shell
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── src/
│       ├── main.rs               # Entry point
│       ├── lib.rs                # App builder, state & command registration
│       ├── state.rs              # Managed session state (Mutex/RwLock/Arc)
│       └── commands/             # Thin IPC handlers calling crates/*
│           ├── folder.rs
│           ├── text_diff.rs
│           ├── binary_diff.rs
│           └── merge.rs
└── ui/                           # React + TypeScript + Vite frontend
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── api/                  # Typed wrappers around Tauri invoke() & events
        ├── store/                # Zustand session/tab state
        ├── components/           # Shared UI (SplitPane, Toolbar, Minimap, StatusBar)
        └── views/
            ├── HomeView.tsx      # Session launcher (Folder / Text / Hex / 3-Way)
            ├── FolderCompare/    # Virtualized tree table, filters, sync preview modal
            ├── TextCompare/      # Side-by-side CodeMirror panes, diff gutter, hunk arrows
            ├── HexCompare/       # Virtualized hex/ASCII grid, diff minimap, byte inspector
            └── MergeCompare/     # 3-way top panes + bottom output editor
```

---

## 5. Phased Implementation Roadmap (With Rust Learning Milestones)

Each milestone produces a working, testable increment and introduces a focused set of Rust concepts explained step by step as we write the code.

### Milestone 0: Environment Setup & Project Scaffolding
- **Deliverables:**
  - Initialize Git repository and `.gitignore`.
  - Install/verify Rust toolchain (`rustup`, `cargo`, MSVC build tools on Windows) and verify Node/npm setup.
  - Create the Cargo Workspace (`Cargo.toml`), empty engine crates, Tauri v2 shell (`src-tauri`), and React+Vite+Tailwind frontend (`ui/`).
  - Verify a "Hello ComparePP" round-trip IPC call from React to Rust and back.
- **Rust Concepts Introduced:** Cargo workspaces, crates & modules (`mod`, `pub`, `use`), `Cargo.toml` dependencies, `#[tauri::command]`, `serde::Serialize`.
- **Verification:** `cargo test --workspace` passes and `npm run tauri dev` launches the desktop window.

### Milestone 1: Folder Comparison Engine & Binary Verification (Core + UI)
- **Deliverables:**
  - Build `comparepp-folder`: recursive parallel directory scanner, metadata compare, streaming CRC32/BLAKE3 hash compare, and fast byte-by-byte binary compare.
  - Add glob/name filtering and status aggregation up the folder tree.
  - Build the **Folder Compare UI**: path pickers, drag-and-drop folders, virtualized side-by-side tree table, color-coded status icons, filter bar (*All / Diffs Only / Same / Orphans*), and live progress + cancel button.
  - Implement Sync Action Planner (dry-run preview modal) and safe execution (copy, overwrite, delete to Recycle Bin).
- **Rust Concepts Introduced:** Ownership & borrowing (`&Path`, `PathBuf`), `Result<T, E>` and the `?` operator, `enum` with data (tagged unions), `HashMap`/`BTreeMap`, buffered I/O (`BufReader`), `rayon` parallel iterators, `Arc<AtomicBool>` for cancellation.
- **Verification:** Comprehensive unit/integration tests using temporary directories (`tempfile` crate) verifying identical, modified, binary-different, and orphan files; UI accurately compares real project folders.

### Milestone 2: Side-by-Side Text Compare & Editing
- **Deliverables:**
  - Build `comparepp-diff`: encoding/line-ending detection, binary file sniffing, 2-way line diff (Myers/Patience), aligned row generation, and intra-line word/character diffing.
  - Build the **Text Compare UI**: synchronized dual CodeMirror 6 panes, syntax highlighting, diff overview minimap/scrollbar, Next/Prev Diff navigation, copy hunk Left ↔ Right, inline editing, and save with dirty-state indicator.
  - Wire double-clicking a text file inside **Folder Compare** to open a new **Text Compare** tab automatically.
- **Rust Concepts Introduced:** Lifetimes & string slices (`&str` vs `String`), iterators & adapters (`map`, `filter`, `zip`), pattern matching (`match`), traits (`From`, `Display`).
- **Verification:** Unit tests for edge cases (empty files, CRLF vs LF, UTF-16, trailing newlines, large 100k-line files); smooth scrolling and editing in UI.

### Milestone 3: Side-by-Side Hex / Binary Compare
- **Deliverables:**
  - Build `comparepp-binary`: windowed file reader (`Seek` + buffered reads), background diff-range scanner building a compact diff map, byte-level comparison, and data-type decoder (LE/BE integers & floats).
  - Build the **Hex Compare UI**: virtualized side-by-side Offset / Hex / ASCII columns, highlighted differing bytes, diff overview bar, Next/Prev Diff jump, Go-to-Offset dialog, Byte Inspector panel, and byte-range copy Left ↔ Right.
  - Wire double-clicking a binary file inside **Folder Compare** (or clicking "Open in Hex Compare") to open a **Hex Compare** tab.
- **Rust Concepts Introduced:** Slices (`&[u8]`), byte arrays & endianness (`u32::from_le_bytes`, `from_be_bytes`), file seeking (`std::io::Seek`), `Range<u64>`, smart pointers (`Mutex`/`RwLock`) for caching open file handles in Tauri state.
- **Verification:** Tested with both small patched binaries and a large (>500 MB) generated test file confirming low memory usage and instant opening.

### Milestone 4: 3-Way Merge & Git CLI Integration
- **Deliverables:**
  - Extend `comparepp-diff` with 3-way merge resolution (Base, Left, Right → auto-merged chunks + conflict blocks).
  - Build the **3-Way Merge UI**: 3 synchronized top panes + editable merged bottom pane, conflict navigator, and one-click conflict resolution (*Left*, *Right*, *Both*).
  - Build `comparepp-cli`: accepts `diff` and `merge` subcommands, opens the GUI with pre-loaded paths, waits for window/tab completion, and returns proper exit codes for `git difftool` / `git mergetool`.
- **Rust Concepts Introduced:** `clap` derive macros, process spawning & exit codes (`std::process::ExitCode`), IPC/CLI argument forwarding in Tauri.
- **Verification:** End-to-end test running `git difftool` and `git mergetool` inside a test Git repo with an intentional merge conflict.

### Milestone 5: Polish, Performance, Persistence & Packaging
- **Deliverables:**
  - Multi-tab workspace (switch freely between Folder, Text, Hex, and Merge tabs).
  - Saved sessions / bookmarks, recent comparisons, customizable keyboard shortcuts, and Dark/Light themes.
  - Optional resyncing binary diff mode for shifted binary files.
  - Cross-platform installers via Tauri bundler: Windows (`.msi` / NSIS `.exe`), macOS (`.dmg`), Linux (`.AppImage` / `.deb`).
- **Rust Concepts Introduced:** Config persistence (`dirs` / Tauri store), release profile optimizations (`lto`, `codegen-units`), benchmarking (`criterion`).
- **Verification:** Clean release build (`cargo tauri build`) on Windows and CI workflow (GitHub Actions) verifying Linux/macOS/Windows builds.

### Milestone 6: Quality of Life & UX Hardening
- **Deliverables:**
  - Mounted Tab State Persistence (`I-001`): Tabs remain mounted in `App.tsx` utilizing hidden DOM states (`hidden` / `block`), preserving path inputs, comparison results, scroll positions, and active states across user tab switches.
  - Dismissible Error Banners (`I-002`): Standardized dismissible alert banners across Folder, Text, Hex/Binary, and 3-Way Merge views.
  - Native OS File & Folder Pickers (`QoL-001`): Integrated `rfd` via `src-tauri/src/commands/system.rs::pick_path_cmd` and `pickPath` in `ui/src/api/tauri.ts` with Browse buttons across all comparison views.
  - Tailwind v4 Dark Variant & Pastel Light Mode (`QoL-002`): Added `@custom-variant dark (&:where(.dark, .dark *));` in `ui/src/index.css` for clean class-based `.dark` mode switching.
  - Live Editing & Undo/Redo (`QoL-003` & `QoL-004`): Live editable Left/Right panes in `TextCompareView` Edit Mode paired with a 50-entry Undo/Redo history stack (`Ctrl+Z` / `Ctrl+Y`) guarded against input/textarea focus.
  - Layout Spacing & Hex Column Polish (`QoL-005`): Increased pane gaps and 8-byte hex column grouping spacing in `HexCompareView` and comparison interfaces.
- **Verification:** `npm --prefix ui test` and `npm --prefix ui run build` pass successfully.

### Milestone 7: Live Editable Text Panes, Scratchpad Compare & Manual Alignment
- **Objectives & Highlights:**
  - **Resolves & Upgrades `QoL-003` (from Milestone 6):** Replaces the read-only diff table in `TextCompareView` with always-editable, synchronized side-by-side live editors (**CodeMirror 6**) supporting full multi-line selection, copy/paste, IME input, syntax highlighting, and viewport virtualization.
  - **On-the-Fly Live Comparison:** Continuously re-diffs Left and Right panes as the user types using debounced Rust IPC (`150–250 ms`) guarded by monotonic request IDs (discarding stale out-of-order responses), with an optional path to Rust-side session buffers + edit deltas for very large files (50k+ lines).
  - **Scratchpad & Mixed-Mode Paste Compare:** Both panes start mounted and editable with no files required—users can paste text directly into Left and/or Right panes (or compare a file on disk against pasted text) and optionally persist untitled buffers via a native **Save As…** dialog.
  - **User-Adjustable Text Alignment (Manual Sync Anchors):** Users can pin any Left line to any Right line so the diff engine partitions the documents and restarts matching cleanly from each anchor point—automatically tracking anchor line shifts as edits occur above them.
- **Deliverables:**
  - **Rust Anchored Diff Engine (`comparepp-diff` + `src-tauri`):**
    - Add `AlignmentAnchor { left_line, right_line }` (1-based) with monotonic, non-crossing validation.
    - Partition `diff_text` into independent segments split at each anchor, emitting pinned rows (`is_anchor: true`) with inline character diffs and restarting matching after every anchor.
    - Preserve trailing empty lines in line splitting so pressing `Enter` at EOF behaves naturally during live editing.
    - Update `copy_hunk`, `diff_text_strings_cmd`, and `copy_text_hunk_cmd` to accept anchors, and add `pick_save_path_cmd` (`rfd::FileDialog::save_file()`) for saving scratchpad buffers.
  - **Synchronized Live Dual Editor UI (`ui/src/views/TextCompare/`):**
    - Integrate dual synchronized **CodeMirror 6** (`EditorView`) panes with diff line/inline decorations and block spacer widgets (`Decoration.widget`) for aligned phantom gaps and synchronized scrolling.
    - Keep both panes mounted and editable on tab open (supporting fileless scratchpad and mixed file + clipboard workflows) with *"Untitled (Scratchpad)"* labels and Save-As fallback when no path is set.
    - Wire debounced live re-diffing, hunk copy arrows, and unified Undo/Redo preserving both text and alignment anchors.
  - **Interactive Alignment Controls & Drift Tracking:**
    - Add two-click *"Align With…"* gutter/context action (select Left line → click target Right line), anchor pin indicators with one-click unpin, and a toolbar *"Clear Alignments"* action.
    - Automatically shift anchor line numbers when lines are inserted or deleted above pinned rows (via CodeMirror `ChangeSet.mapPos()` / line-delta mapping) and remove anchors when a pinned line is deleted.
- **Verification:**
  - Rust unit tests covering single/multiple anchors, crossing-anchor rejection/normalization, trailing empty lines, and anchor-aware `copy_hunk` (`cargo test -p comparepp-diff`).
  - Frontend tests (`npm --prefix ui test`, `npm --prefix ui run build`) and interactive verification of fileless paste compare, live typing re-diff, manual alignment pinning/unpinning, anchor drift during edits, Undo/Redo, and Save As.

---

## 6. Local Environment Setup Notes (Windows)

Based on an initial check of this machine:
- **Git:** Installed (`2.56.1`).
- **Node.js:** Installed (`v26.13.0` via `fnm`).
  - *Note:* PowerShell script execution policy currently blocks `npm.ps1`. Before running `npm` commands in PowerShell, either run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` or invoke `npm.cmd`.
- **Rust (`rustc` / `cargo`):** Not yet detected on `PATH`. Before Milestone 0 code scaffolding, we will need:
  1. **Rustup** (installs `rustc`, `cargo`, and `rust-analyzer`): https://rustup.rs/ (or `winget install Rustlang.Rustup`).
  2. **Visual Studio Build Tools 2022** with the *"Desktop development with C++"* workload (required by Rust's `x86_64-pc-windows-msvc` linker and Tauri).
  3. **WebView2 Runtime** (pre-installed on Windows 11 and modern Windows 10).

---

## 7. Key Architectural Risks & Mitigations

| Risk | Mitigation |
| :--- | :--- |
| **Memory spikes on large files (100 MB – 5 GB)** | Never pass full binary files or huge text files blindly across Tauri IPC. Use chunked/windowed reads in Rust and virtualized rendering (`@tanstack/react-virtual`) in React. |
| **Windows file locking & long paths (`>260 chars`)** | Open files read-only with non-exclusive sharing during scans; handle `PermissionDenied` per-file without aborting the whole folder scan; handle extended path prefixes cleanly. |
| **Accidental data loss during folder sync** | Always require a Dry-Run Action Preview before sync; route deletions to the OS Trash/Recycle Bin by default; write edited files via temporary file + atomic replace. |
| **Cross-platform path & case sensitivity bugs** | Normalize relative comparison keys with configurable case-sensitivity (default case-insensitive on Windows/macOS, case-sensitive on Linux, overridable per session). |
| **Rust learning curve slowing progress** | Keep engine crates modular with clear comments, small well-typed structs, and unit tests. Walk through new Rust idioms explicitly as each module is built. |
