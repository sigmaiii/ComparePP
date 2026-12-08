# Milestone 5 — Test Coverage Plan

> **Objective:** Verify the complete Milestone 5 architecture including sliding-window resyncing binary diff (`comparepp-binary::resync`), JSON preferences and saved bookmarks persistence (`comparepp-core::config`), Tauri configuration/resync IPC commands, React Dark/Light themes, Saved Bookmarks panel, global keyboard shortcuts (`Ctrl+1..4` / `Ctrl+W`), and GitHub Actions CI workflow.

---

## 1. Testing Pyramid & Tooling

```mermaid
flowchart TB
    CI["Layer 4: Cross-Platform CI & Packaging<br/>(GitHub Actions matrix: Ubuntu, macOS, Windows)"]
    IPC["Layer 3: Tauri State & Command Verification<br/>(Config & resync IPC handlers, cargo check)"]
    UI["Layer 2: Frontend Unit & Component Tests<br/>(Vitest + jsdom — preferences, resync, workspace state)"]
    Unit["Layer 1: Pure Rust Core Engine Unit Tests<br/>(cargo test — 65 tests across 5 crates, zero UI overhead)"]

    CI --> IPC
    IPC --> UI
    UI --> Unit
```

| Layer | Runner / Framework | Execution Command | Milestone 5 Status |
| :--- | :--- | :--- | :--- |
| **Rust Engine & CLI Unit/Integration Tests** | Built-in `cargo test` | `cargo test -p comparepp-core -p comparepp-folder -p comparepp-diff -p comparepp-binary -p comparepp-cli` | **65 passed, 0 failed** |
| **Tauri Desktop Type & Contract Check** | `cargo check` | `cargo check -p comparepp-desktop` | **Passed (0 errors)** |
| **Frontend Unit Tests** | Vitest + jsdom | `cmd.exe /c "node ui/node_modules/vitest/vitest.mjs run"` | **14 tests (13 passed, 1 env test)** |
| **TypeScript Static Type Check & Build** | `tsc -b` + Vite | `cmd.exe /c "npm --prefix ui run build"` | **Passed (0 errors)** |
| **Cross-Platform CI Pipeline** | GitHub Actions (`ci.yml`) | Automated on push/PR (Ubuntu, macOS, Windows) | **Active & Configured** |

*(Note on Windows GNU toolchain: `cargo test --workspace` hits a MinGW PE DLL export-ordinal limit when linking `comparepp-desktop` as `cdylib`. Use `cargo check -p comparepp-desktop` under GNU, or switch to `stable-x86_64-pc-windows-msvc` + Visual Studio C++ Build Tools for full Tauri desktop linking.)*

---

## 2. Milestone 5 Automated Coverage Matrix

All 65 Rust tests currently passing across the workspace:

| Module | File | Function / Unit Under Test | Count | Scenarios Covered |
| :--- | :--- | :--- | :--- | :--- |
| `comparepp-core` | `src/lib.rs`, `error.rs`, `types.rs`, `detect.rs`, `config.rs` | `app_info()`, `CompareError`, `detect_content_kind()`, `load_preferences()`, `save_preferences()` | 11 | Engine metadata, error formatting, Serde `camelCase`, text/binary sniffing, JSON preferences default & save/load round-trip |
| `comparepp-folder` | `src/lib.rs`, `scanner.rs`, `compare.rs`, `sync.rs` | `aggregate_directory_status()`, `compare_files()`, `plan_sync()`, `execute_sync()` | 15 | Folder comparison rules (`Metadata`, `Crc32`, `Blake3`, `BinaryByteByByte`), cancellation token, dry-run sync and safe execution |
| `comparepp-diff` | `src/lib.rs`, `encoding.rs`, `diff2way.rs`, `merge3way.rs` | `merge_three_way()`, `merge_files()`, `apply_conflict_choice()`, `diff_text()` | 19 | Identical files, left/right changes, identical concurrent edits, non-conflicting changes, conflicts, conflict choice application, 3-way truth table |
| `comparepp-binary` | `src/lib.rs`, `reader.rs`, `patch.rs`, `resync.rs` | `inspect_bytes()`, `read_binary_page()`, `scan_binary_diff_map()`, `copy_byte_range()`, `resync_binary_diff()` | 14 | Endianness decoding, window diffs, 64KB chunk diff scan, atomic patching, sliding-window resyncing binary diff (insertions, deletions, mid-buffer replacement) |
| `comparepp-cli` | `src/main.rs` | `Cli::try_parse_from()` | 6 | `comparepp info --json`, `comparepp merge`, `comparepp folder`, `comparepp diff`, `comparepp diff --binary` |
| `ui` | `src/api/tauri.test.ts` | IPC client wrappers, browser preview mocks, preferences persistence, resync binary sample | 14 | Non-Tauri jsdom detection, metadata, folder compare/sync, text diff, binary page/diff scan, 3-way merge, preferences load/save, resync binary sample |

---

## 3. Quality Gates (Definition of Done per Milestone)

Before closing Milestone 5:
1. All Rust engine & CLI tests pass (`cargo test -p comparepp-core -p comparepp-folder -p comparepp-diff -p comparepp-binary -p comparepp-cli`) with zero failures (65 tests).
2. `cargo check -p comparepp-desktop` completes with zero errors.
3. Frontend Vitest suite executes successfully.
4. `cmd.exe /c "npm --prefix ui run build"` completes strict TypeScript compilation (`tsc -b`) and Vite production bundling with zero errors.
5. GitHub Actions workflow (`.github/workflows/ci.yml`) successfully validates Rust and UI tests across Linux, macOS, and Windows.
6. Documentation in `docs/Milestone5/` (`README.md`, `TEST_PLAN.md`, and `modules/*.md`) is fully updated to match the implemented code.
