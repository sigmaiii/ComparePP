# CompareApp (ComparePP) — Developer & Operator Runbook

> Quick-reference runbook for installing dependencies, running the desktop app / CLI / web preview, executing tests, building release binaries, and resolving common environment issues on **Windows**, **macOS**, and **Linux**.

---

## 1. Quickstart (5-Minute Setup)

```bash
# 1. Clone the repository
git clone https://github.com/sigmaiii/ComparePP.git
cd ComparePP

# 2. Install frontend dependencies (use `npm.cmd` in restricted Windows PowerShell)
npm --prefix ui install

# 3. Verify frontend tests & TypeScript build
npm --prefix ui test
npm --prefix ui run build

# 4. Run the standalone CLI (pure Rust, no GUI libs required)
cargo run -p comparepp-cli -- info --json

# 5. Launch the UI:
#    Option A — Browser preview mode (fast UI iteration, anchored preview mocks)
npm --prefix ui run dev

#    Option B — Full Tauri v2 desktop app (run from repo root; live Rust engine & native dialogs)
#      Windows:
.\ui\node_modules\.bin\tauri.cmd dev
#      macOS / Linux:
./ui/node_modules/.bin/tauri dev
```

---

## 2. Dependencies Installation Guide

### 2.1 Core Tools (All Platforms)

| Tool | Minimum / Recommended Version | Required For | Install |
| :--- | :--- | :--- | :--- |
| **Git** | 2.30+ | Source checkout & `difftool`/`mergetool` | [git-scm.com](https://git-scm.com/) |
| **Rust (`rustup` / `cargo`)** | **1.77.2+** (latest `stable`, Rust 2021 edition) | All Rust crates, CLI, and Tauri shell | [rustup.rs](https://rustup.rs/) |
| **Node.js & npm** | **Node.js v20+** (LTS) | React + Vite + CodeMirror 6 UI & Tauri CLI | [nodejs.org](https://nodejs.org/) or `fnm` / `nvm` |

> **CLI-only fast path:** If you only want to build or test `comparepp` (`crates/comparepp-cli`) and the 4 core engine crates (`comparepp-core`, `comparepp-folder`, `comparepp-diff`, `comparepp-binary`), **only Rust is required** — Node.js and OS WebView/GTK libraries are not needed.

---

### 2.2 Platform-Specific Desktop Dependencies (`src-tauri` / Tauri v2 + `rfd`)

#### Windows (10 / 11)
1. **Rust MSVC toolchain (recommended for desktop linking):**
   ```powershell
   winget install Rustlang.Rustup
   rustup default stable-x86_64-pc-windows-msvc
   ```
2. **Visual Studio 2022 C++ Build Tools:**
   - Install [Build Tools for Visual Studio 2022](https://visualstudio.microsoft.com/visual-cpp-build-tools/) and select the **"Desktop development with C++"** workload (provides MSVC `link.exe` and Windows SDK).
3. **Microsoft Edge WebView2 Runtime:**
   - Pre-installed on Windows 11 and modern Windows 10. On older Windows 10 or Windows Server installations, install the [Evergreen Standalone WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/).
4. **Node.js (v20+):**
   ```powershell
   winget install Schniz.fnm
   fnm install --lts
   ```
   > **PowerShell tip:** If Windows PowerShell blocks `npm.ps1` due to execution policy, use `npm.cmd` (e.g., `npm.cmd --prefix ui install`), run in Command Prompt / Git Bash, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

#### macOS (Apple Silicon & Intel)
1. **Xcode Command Line Tools:**
   ```bash
   xcode-select --install
   ```
2. **Rust & Node.js:**
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   brew install node@20
   ```

#### Linux
Tauri v2 (`libwebkit2gtk-4.1`) and native file dialogs (`rfd` via GTK3) require native development headers:

- **Ubuntu / Debian:**
  ```bash
  sudo apt update
  sudo apt install -y \
    build-essential pkg-config curl file \
    libwebkit2gtk-4.1-dev libgtk-3-dev \
    libayatana-appindicator3-dev librsvg2-dev libssl-dev \
    libxdo-dev
  ```
- **Fedora:**
  ```bash
  sudo dnf install -y \
    @development-tools pkg-config \
    webkit2gtk4.1-devel gtk3-devel \
    libappindicator-gtk3-devel librsvg2-devel openssl-devel \
    libxdo-devel
  ```
- **Arch Linux:**
  ```bash
  sudo pacman -S --needed \
    base-devel pkgconf webkit2gtk-4.1 gtk3 \
    libappindicator-gtk3 librsvg openssl xdotool
  ```

---

### 2.3 Project Dependency Installation

```bash
# Install frontend packages (React 19, CodeMirror 6, Tailwind v4, Zustand, Vitest, Tauri CLI)
npm --prefix ui install

# Rust Cargo dependencies are fetched automatically on first `cargo check` / `cargo test` / `cargo build`
cargo fetch
```

---

## 3. Running the Application

### 3.1 Desktop Application (Tauri v2 — Full Features)
Runs the Vite dev server on `http://localhost:1420` and launches the native desktop shell connected to the live Rust engine.

> **Important:** Tauri CLI must be invoked from the **repository root** (where `src-tauri/` lives). Do **not** use `npm --prefix ui run tauri dev` — `--prefix ui` changes the working directory to `ui/`, where `src-tauri/tauri.conf.json` cannot be found.

```powershell
# Windows (PowerShell / Command Prompt — run from repo root)
.\ui\node_modules\.bin\tauri.cmd dev
```
```bash
# macOS / Linux (run from repo root)
./ui/node_modules/.bin/tauri dev

# Cross-platform alternative (if cargo-tauri is installed via `cargo install tauri-cli`)
cargo tauri dev
```

### 3.2 Browser Preview Mode (UI-Only Development)
Starts Vite at `http://localhost:1420` without compiling `src-tauri`. Uses typed browser-preview mocks in `ui/src/api/tauri.ts` (including anchored LCS text diffing and live CodeMirror 6 scratchpad editing):
```bash
npm --prefix ui run dev
```

### 3.3 Standalone CLI (`comparepp`)
```bash
# Print engine metadata as JSON
cargo run -p comparepp-cli -- info --json

# Compare two directories (rules: metadata | crc32 | blake3 | binary)
cargo run -p comparepp-cli -- folder <LEFT_DIR> <RIGHT_DIR> --rule blake3

# Compare two text files
cargo run -p comparepp-cli -- diff <LEFT_FILE> <RIGHT_FILE> --ignore-whitespace --ignore-case

# Compare two binary files
cargo run -p comparepp-cli -- diff <LEFT_BIN> <RIGHT_BIN> --binary

# Perform a 3-way merge (exit code 0 = clean merge, 1 = conflicts)
cargo run -p comparepp-cli -- merge <BASE> <LOCAL> <REMOTE> <OUTPUT>
```

### 3.4 Text Compare Quick Guide (Milestone 7)
- **Fileless Scratchpad Compare:** Open a **Text Compare** tab (`Ctrl+2`) and paste or type directly into Left and Right panes — live comparison updates automatically (`160 ms` debounce) with zero files required.
- **Mixed Mode:** Load a file via **Browse** on one side and paste text on the other.
- **Manual Alignment Pins:** Click the gutter pin icon (`○`) next to any line in one pane, then click the target line (or its pin icon) in the opposite pane to force alignment and restart diff matching from that point. Press `Esc` to cancel, click a pinned `●` to unpin, or click **Clear Alignments**.
- **Save / Save As:** Click **Save Left** / **Save Right**; untitled scratchpad buffers automatically open a native **Save As…** dialog (or trigger a file download in browser preview).

### 3.5 Git `difftool` & `mergetool` Integration
Once `comparepp` is installed on your `PATH`, add to `~/.gitconfig`:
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

## 4. Test & Verification Commands

### 4.1 Frontend Tests & Build (`ui/`)
```bash
# Run all Vitest unit & component tests (26 tests)
npm --prefix ui test

# Watch mode during UI development
npm --prefix ui run test:watch

# Strict TypeScript check (`tsc -b`) + Vite production bundle (`ui/dist/`)
npm --prefix ui run build
```

### 4.2 Rust Engine, CLI & Desktop Verification
```bash
# Run all pure-Rust engine & CLI tests (works headless on Linux without WebKitGTK)
cargo test --workspace --exclude comparepp-desktop

# Run a single crate's tests (e.g., Milestone 7 anchored diff engine)
cargo test -p comparepp-diff

# Run the entire workspace test suite (requires desktop prerequisites)
cargo test --workspace

# Fast type-check for the Tauri desktop crate
cargo check -p comparepp-desktop

# Type-check all non-desktop crates + test targets under Windows GNU toolchain
cargo +stable-x86_64-pc-windows-gnu check --workspace --exclude comparepp-desktop --tests
```

### 4.3 Full Pre-Commit Verification Checklist
```bash
cargo test --workspace --exclude comparepp-desktop
cargo check -p comparepp-desktop
npm --prefix ui test
npm --prefix ui run build
```
*(CI automatically runs the cross-platform matrix across Ubuntu, macOS, and Windows via [.github/workflows/ci.yml](../.github/workflows/ci.yml).)*

---

## 5. Building & Installing for Production

### 5.1 Release CLI Binary
```bash
# Build optimized release executable at target/release/comparepp(.exe)
cargo build --release -p comparepp-cli

# Or install directly into ~/.cargo/bin (available globally on PATH)
cargo install --path crates/comparepp-cli
```

### 5.2 Native Desktop Installers / Bundles
Run from the **repository root** (builds `ui/dist` and packages OS installers under `target/release/bundle/` — Windows `.msi`/`.exe`, macOS `.app`/`.dmg`, Linux `.AppImage`/`.deb`):
```powershell
# Windows
.\ui\node_modules\.bin\tauri.cmd build
```
```bash
# macOS / Linux
./ui/node_modules/.bin/tauri build

# Cross-platform alternative (with global cargo-tauri)
cargo tauri build
```
> **macOS bundle icons:** `src-tauri/icons/` currently ships `32x32.png`, `128x128.png`, and `icon.ico`. Add `icon.icns` (and `128x128@2x.png`) to `src-tauri/icons/` and `src-tauri/tauri.conf.json` before packaging signed macOS releases.

---

## 6. Troubleshooting

| Symptom | Cause | Resolution |
| :--- | :--- | :--- |
| `npm --prefix ui run tauri dev` fails / cannot detect Tauri app | `--prefix ui` runs Tauri with working directory `ui/`, while `src-tauri/` is at the repository root | Invoke Tauri from the **repository root**: `.\ui\node_modules\.bin\tauri.cmd dev` (Windows), `./ui/node_modules/.bin/tauri dev` (macOS/Linux), or `cargo tauri dev`. |
| `npm.ps1 cannot be loaded because running scripts is disabled` (Windows PowerShell) | PowerShell ExecutionPolicy blocks `.ps1` shims | Use `npm.cmd` instead of `npm`, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |
| `link: extra operand ... Try 'link --help'` during `cargo test` / `cargo build` (Windows) | Git for Windows' `/usr/bin/link.exe` appears ahead of MSVC's `link.exe` on `PATH` (or VS C++ Build Tools is missing) | Install Visual Studio 2022 C++ Build Tools and run from a **Developer PowerShell for VS 2022**, or ensure MSVC's `link.exe` precedes `Git\usr\bin` in `PATH`. |
| `dlltool.exe: program not found` / `CreateProcess` under `windows-gnu` | `stable-x86_64-pc-windows-gnu` needs MinGW-w64 (`dlltool` + `as.exe`) to link `windows-sys` / `getrandom` binaries | Install MSYS2/MinGW-w64 binutils on `PATH`, or switch to `stable-x86_64-pc-windows-msvc` + VS 2022 Build Tools. Pure type-checking still works via `cargo +stable-x86_64-pc-windows-gnu check --workspace --exclude comparepp-desktop --tests`. |
| `cargo test --workspace` fails on Linux mentioning `webkit2gtk` or `gtk+-3.0` | Missing Tauri v2 Linux dev libraries | Install the Linux packages in Section 2.2, or run `cargo test --workspace --exclude comparepp-desktop` for headless/CLI testing. |
| Vite exits immediately saying port `1420` is in use | `ui/vite.config.ts` sets `strictPort: true` to match `src-tauri/tauri.conf.json` | Stop the existing process listening on port `1420` before launching `npm --prefix ui run dev` or `tauri dev`. |
