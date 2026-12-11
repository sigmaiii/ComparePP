# CompareApp

A fast, cross-platform desktop & CLI file, binary, and folder comparison tool built with **Rust**, **Tauri v2**, and **React / TypeScript / Vite**.

---

## Features (Milestones 0–7 Complete)

- **Folder Compare & Safe Sync (`comparepp-folder`)**
  - Parallel recursive directory scanning (`walkdir` + `rayon`) with include/exclude glob filters (`globset`) and `AtomicBool` cancellation.
  - Selectable comparison rules: **Metadata** (size + timestamp tolerance), **CRC32**, **BLAKE3**, and **Byte-by-Byte Binary** (short-circuiting on size mismatch or first differing byte).
  - Bottom-up directory status bubbling (`Identical`, `Different`, `LeftOnly`, `RightOnly`, `TypeMismatch`, `Error`).
  - Dry-run **Sync Planner** (*Update* / *Mirror* Left ↔ Right) and safe execution routing deletions to the OS Recycle Bin (`trash`).
- **Side-by-Side Text Compare, Editing & Undo/Redo (`comparepp-diff`)**
  - BOM & encoding detection (`encoding_rs`: UTF-8, UTF-16 LE/BE, Windows-1252 fallback) and line-ending preservation (`LF`/`CRLF`/`CR`).
  - 2-way Myers diff (`similar`) with aligned phantom spacer rows, UTF-8-safe intra-line character highlights, ignore whitespace/EOL/case options, hunk navigation, hunk copy (`→` / `←`), and inline editing.
  - Always-editable dual **CodeMirror 6** panes (`QoL-003`) with on-the-fly debounced comparison, fileless **Scratchpad** paste compare, native **Save As…** (`rfd`), **Manual Alignment Pins** (restarting matching around pinned lines with automatic anchor-drift tracking), and a 50-entry Undo/Redo history stack (`Ctrl+Z` / `Ctrl+Y`).
  - Double-clicking a file in **Folder Compare** opens it directly in a **Text Compare** tab.
- **Side-by-Side Hex / Binary Compare & Resync (`comparepp-binary`)**
  - Windowed/paged reads (`Seek` + buffered I/O) and 64 KB streaming diff-map scanning with chunk-boundary range merging and cancellation.
  - Synchronized 16-byte Offset / Hex / ASCII grid, Go-to-Offset, Prev/Next Diff Range navigation, live **Byte Inspector** (`u8`–`u64`, `f32`/`f64`, Little/Big Endian), and atomic byte-range patching.
  - **Sliding-window resyncing binary diff (`resync.rs`)** detecting shifted insertions and deletions robustly.
- **3-Way Merge & Git CLI (`comparepp-diff` + `comparepp-cli`)**
  - 4-pane 3-way merge (*Left / Base / Right* + editable *Merged Output*) with auto-resolution of non-conflicting and identical concurrent edits, conflict navigation, and one-click conflict resolution (*Take Left*, *Take Right*, *Take Both*, *Take Base*).
  - Standalone `comparepp` CLI supporting `info`, `folder`, `diff` (text & `--binary`), and `merge` with standard exit codes (`0` = identical/clean merge, `1` = differences/conflicts) for `git difftool` and `git mergetool`.
- **Quality of Life, Persistence, Themes & UX Hardening (`comparepp-core`, `src-tauri`, `ui`)**
  - Mounted tab persistence (`I-001`) preserving paths, results, and scroll positions across tab switches.
  - Dismissible error banners (`I-002`) across all comparison views.
  - Native OS file & folder dialog pickers (`QoL-001`) via `rfd` and Browse buttons across all views.
  - Pastel Light Mode surfaces and high-contrast dark text (`QoL-002`) with reactive theme toggle (`Sun` / `Moon`) and JSON configuration persistence (`config.rs`).
  - Interactive **Saved Bookmarks** panel on the Home view.
  - Global keyboard shortcuts (`Ctrl+1`–`4` for opening session tabs, `Ctrl+W` for closing active tab).
  - Cross-platform **GitHub Actions CI** workflow (`.github/workflows/ci.yml`) validating Rust and UI tests across Linux, macOS, and Windows.

---

## Repository Structure

```text
ComparePP/
├── Cargo.toml                    # Cargo Workspace root
├── crates/
│   ├── comparepp-core/           # Shared DTOs, errors, binary/text sniffing, config persistence
│   ├── comparepp-folder/         # Directory walker, comparison rules, sync planner/executor
│   ├── comparepp-diff/           # 2-way text diff, encoding, inline spans, 3-way merge
│   ├── comparepp-binary/         # Paged binary reader, diff-map scanner, inspector, resync, patcher
│   └── comparepp-cli/            # `comparepp` CLI binary (terminal & Git integration)
├── src-tauri/                    # Tauri v2 desktop shell, AppState, IPC commands (including config, resync, rfd)
├── ui/                           # React 19 + TypeScript + Vite + Tailwind v4 + CodeMirror 6 + Zustand UI
└── docs/
    ├── RUNBOOK.md                # Developer & operator runbook (install, run, test, build, troubleshoot)
    ├── PLAN.md                   # Architecture & phased implementation roadmap
    ├── Milestone0/               # Foundation & scaffolding docs
    ├── Milestone1/               # Folder Compare & Sync docs
    ├── Milestone2/               # Side-by-Side Text Compare docs
    ├── Milestone3/               # Hex / Binary Compare docs
    ├── Milestone4/               # 3-Way Merge & Git CLI docs
    ├── Milestone5/               # Polish, Performance, Persistence & Packaging docs
    ├── Milestone6/               # Quality of Life & UX Hardening docs
    └── Milestone7/               # Live Editable Text Panes, Scratchpad Compare & Manual Alignment docs
```

---

## Prerequisites

### Core Tools (All Platforms)
- **Rust** (`rustup`, `cargo` — latest stable recommended, **1.77.2+** for Tauri v2, Rust 2021 edition)
- **Node.js** (**v20+** recommended) and **npm** *(required for the UI & desktop app; not needed if you only build `comparepp-cli`)*

### Platform-Specific Dependencies (Desktop App / `src-tauri`)

> **CLI-only note:** If you only need the `comparepp` CLI (`crates/comparepp-cli`), you only need Rust — no Node.js or GUI/WebView libraries are required.

- **Windows**
  - **Visual Studio 2022 C++ Build Tools** with the *Desktop development with C++* workload and `stable-x86_64-pc-windows-msvc` toolchain (required for Tauri desktop linking).
    - The 5 pure-Rust core/CLI crates also compile and test under `stable-x86_64-pc-windows-gnu` (MinGW-w64).
  - **Microsoft Edge WebView2 Runtime** (pre-installed on Windows 11; install manually on older Windows 10 / Server machines if missing).
- **macOS**
  - **Xcode Command Line Tools**: `xcode-select --install`
- **Linux (Debian / Ubuntu)**
  - Tauri v2 WebView, GTK3, and `rfd` native file dialog system libraries:
    ```bash
    sudo apt update
    sudo apt install -y \
      build-essential pkg-config curl file \
      libwebkit2gtk-4.1-dev libgtk-3-dev \
      libayatana-appindicator3-dev librsvg2-dev libssl-dev \
      libxdo-dev
    ```
  - On Fedora / Arch, install the equivalent Tauri v2 Linux prerequisites (`webkit2gtk4.1-devel` / `webkit2gtk-4.1`, `gtk3`, `openssl`, `librsvg`, `libappindicator`).

---

## Getting Started

> **Windows PowerShell tip:** If PowerShell blocks `npm.ps1` due to execution policy, substitute `npm.cmd` for `npm` (or run commands in Command Prompt / Git Bash).

### 1. Install Frontend Dependencies
```bash
npm --prefix ui install
```

### 2. Run the CLI (`comparepp`)
```bash
# Engine metadata
cargo run -p comparepp-cli -- info --json

# Compare two directories
cargo run -p comparepp-cli -- folder <LEFT_DIR> <RIGHT_DIR> --rule blake3

# Compare two text files
cargo run -p comparepp-cli -- diff <LEFT_FILE> <RIGHT_FILE> --ignore-whitespace

# Compare two binary files
cargo run -p comparepp-cli -- diff <LEFT_BIN> <RIGHT_BIN> --binary

# 3-way merge
cargo run -p comparepp-cli -- merge <BASE> <LOCAL> <REMOTE> <OUTPUT>
```

### 3. Run the UI (Development)
```bash
# Browser preview mode (uses typed fallback mocks when outside Tauri WebView)
npm --prefix ui run dev

# Full Tauri desktop app (must be run from the repo root, where `src-tauri/` lives)
# Windows:
.\ui\node_modules\.bin\tauri.cmd dev
# macOS / Linux:
./ui/node_modules/.bin/tauri dev
```

---

## Building & Installing (Release)

### Standalone CLI (`comparepp`)
```bash
# Build optimized release binary at target/release/comparepp(.exe)
cargo build --release -p comparepp-cli

# Or install `comparepp` directly onto your Cargo PATH (~/.cargo/bin)
cargo install --path crates/comparepp-cli
```

### Desktop App Bundle (`CompareApp`)
```bash
# Builds ui/dist and packages native installers/bundles under target/release/bundle/ (run from repo root)
# Windows:
.\ui\node_modules\.bin\tauri.cmd build
# macOS / Linux:
./ui/node_modules/.bin/tauri build
```
> **macOS bundling note:** `src-tauri/icons/` currently ships `32x32.png`, `128x128.png`, and `icon.ico`. Add `icon.icns` (and `128x128@2x.png`) to `src-tauri/icons/` and `src-tauri/tauri.conf.json` before creating signed macOS `.app`/`.dmg` bundles.

---

## Running Tests & Verification

```bash
# Rust core & CLI unit/integration tests (works headless on all OSes without WebKitGTK)
cargo test --workspace --exclude comparepp-desktop

# Full Rust workspace tests including Tauri desktop crate (requires desktop prerequisites)
cargo test --workspace

# Tauri desktop crate type-check
cargo check -p comparepp-desktop

# Frontend Vitest suite
npm --prefix ui test

# Frontend strict TypeScript check & production bundle
npm --prefix ui run build
```

---

## Git `difftool` & `mergetool` Setup

Once `comparepp` is built and on your `PATH`, add the following to your `~/.gitconfig`:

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

## Documentation

- [Developer & Operator Runbook](docs/RUNBOOK.md)
- [Architecture & Implementation Plan](docs/PLAN.md)
- [Milestone 0 — Foundation](docs/Milestone0/README.md)
- [Milestone 1 — Folder Compare & Sync](docs/Milestone1/README.md)
- [Milestone 2 — Side-by-Side Text Compare](docs/Milestone2/README.md)
- [Milestone 3 — Hex / Binary Compare](docs/Milestone3/README.md)
- [Milestone 4 — 3-Way Merge & Git CLI](docs/Milestone4/README.md)
- [Milestone 5 — Polish, Performance, Persistence & Packaging](docs/Milestone5/README.md)
- [Milestone 6 — Quality of Life & UX Hardening](docs/Milestone6/README.md)
- [Milestone 7 — Live Editable Text Panes, Scratchpad Compare & Manual Alignment](docs/Milestone7/README.md)

---

## License

Licensed under the [MIT License](LICENSE).
