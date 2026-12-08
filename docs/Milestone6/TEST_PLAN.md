# Milestone 6 — Test Coverage Plan

> **Objective:** Verify the complete Milestone 6 hardened architecture including mounted tab persistence (`I-001`), dismissible error banners (`I-002`), native OS file/folder pickers via `rfd` (`QoL-001`), pastel Light Mode contrast (`QoL-002`), live editable text comparison with 50-entry Undo/Redo history (`QoL-003` & `QoL-004`), layout and 8-byte hex spacing (`QoL-005`), all 66 workspace Rust unit/integration tests, and 14 frontend Vitest tests.

---

## 1. Testing Pyramid & Tooling

```mermaid
flowchart TB
    CI["Layer 4: Cross-Platform CI & Packaging<br/>(GitHub Actions matrix: Ubuntu, macOS, Windows)"]
    IPC["Layer 3: Tauri State & Command Verification<br/>(Config, resync, and rfd system pickers IPC handlers)"]
    UI["Layer 2: Frontend Unit & Component Tests<br/>(Vitest + jsdom — tab persistence, preferences, resync, workspace state)"]
    Unit["Layer 1: Pure Rust Core Engine Unit Tests<br/>(cargo test — 66 tests across 6 crates, zero UI overhead)"]

    CI --> IPC
    IPC --> UI
    UI --> Unit
```

| Layer | Runner / Framework | Execution Command | Milestone 6 Status |
| :--- | :--- | :--- | :--- |
| **Rust Engine & CLI Unit/Integration Tests** | Built-in `cargo test` | `cargo test --workspace` | **66 passed, 0 failed** |
| **Tauri Desktop Type & Contract Check** | `cargo check` | `cargo check -p comparepp-desktop` | **Passed (0 errors)** |
| **Frontend Unit Tests** | Vitest + jsdom | `cmd.exe /c "node ui/node_modules/vitest/vitest.mjs run"` | **14 tests passed** |
| **TypeScript Static Type Check & Build** | `tsc -b` + Vite | `cmd.exe /c "npm --prefix ui run build"` | **Passed (0 errors)** |
| **Cross-Platform CI Pipeline** | GitHub Actions (`ci.yml`) | Automated on push/PR (Ubuntu, macOS, Windows) | **Active & Configured** |

*(Note on Windows GNU toolchain: `cargo test --workspace` hits a MinGW PE DLL export-ordinal limit when linking `comparepp-desktop` as `cdylib`. Use `cargo check -p comparepp-desktop` under GNU, or switch to `stable-x86_64-pc-windows-msvc` + Visual Studio C++ Build Tools for full Tauri desktop linking.)*

---

## 2. Milestone 6 Automated Coverage Matrix

All 66 Rust tests currently passing across the workspace:

| Module | File | Function / Unit Under Test | Count | Scenarios Covered |
| :--- | :--- | :--- | :--- | :--- |
| `comparepp-core` | `src/lib.rs`, `error.rs`, `types.rs`, `detect.rs`, `config.rs` | `app_info()`, `CompareError`, `detect_content_kind()`, `load_preferences()`, `save_preferences()` | 11 | Engine metadata, error formatting, Serde `camelCase`, text/binary sniffing, JSON preferences default & save/load round-trip |
| `comparepp-folder` | `src/lib.rs`, `scanner.rs`, `compare.rs`, `sync.rs` | `aggregate_directory_status()`, `compare_files()`, `plan_sync()`, `execute_sync()` | 15 | Folder comparison rules (`Metadata`, `Crc32`, `Blake3`, `BinaryByteByByte`), cancellation token, dry-run sync and safe execution |
| `comparepp-diff` | `src/lib.rs`, `encoding.rs`, `diff2way.rs`, `merge3way.rs` | `merge_three_way()`, `merge_files()`, `apply_conflict_choice()`, `diff_text()` | 19 | Identical files, left/right changes, identical concurrent edits, non-conflicting changes, conflicts, conflict choice application, 3-way truth table |
| `comparepp-binary` | `src/lib.rs`, `reader.rs`, `patch.rs`, `resync.rs` | `inspect_bytes()`, `read_binary_page()`, `scan_binary_diff_map()`, `copy_byte_range()`, `resync_binary_diff()` | 14 | Endianness decoding, window diffs, 64KB chunk diff scan, atomic patching, sliding-window resyncing binary diff (insertions, deletions, mid-buffer replacement) |
| `comparepp-cli` | `src/main.rs` | `Cli::try_parse_from()` | 6 | `comparepp info --json`, `comparepp merge`, `comparepp folder`, `comparepp diff`, `comparepp diff --binary` |
| `comparepp-desktop` | `src/lib.rs`, `state.rs` | `AppState::new()`, managed state tests | 1 | Tauri application state and recent sessions tracking |
| `ui` | `src/api/tauri.test.ts` | IPC client wrappers, browser preview mocks, preferences persistence, resync binary sample | 14 | Non-Tauri jsdom detection, metadata, folder compare/sync, text diff, binary page/diff scan, 3-way merge, preferences load/save, resync binary sample |

---

## 3. Quality Gates (Definition of Done per Milestone)

Before closing Milestone 6:
1. All Rust engine & CLI tests pass (`cargo test --workspace`) with zero failures (66 tests).
2. `cargo check -p comparepp-desktop` completes with zero errors.
3. Frontend Vitest suite executes successfully (14 tests passed).
4. `cmd.exe /c "npm --prefix ui run build"` completes strict TypeScript compilation (`tsc -b`) and Vite production bundling with zero errors.
5. GitHub Actions workflow (`.github/workflows/ci.yml`) successfully validates Rust and UI tests across Linux, macOS, and Windows.
6. Documentation in `docs/Milestone6/` (`README.md`, `TEST_PLAN.md`, and `modules/*.md`) is fully updated to match the implemented code.
