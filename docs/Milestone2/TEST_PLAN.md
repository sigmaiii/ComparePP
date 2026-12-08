# Milestone 2 — Test Coverage Plan

> **Objective:** Verify the complete Milestone 2 2-way Myers text diff engine, `encoding_rs` BOM/encoding decoding, inline character highlighting, hunk copying, EOL-preserving file saving, CLI `diff` subcommand, Tauri text diff IPC commands, and React Side-by-Side Text Compare UI while maintaining a fast and deterministic test suite.

---

## 1. Testing Pyramid & Tooling

```mermaid
flowchart TB
    E2E["Layer 4: End-to-End & CLI Integration<br/>(File pairs, ignore options, comparepp diff exit codes)"]
    IPC["Layer 3: Tauri State & Command Verification<br/>(Text diff IPC handlers, cargo check -p comparepp-desktop)"]
    UI["Layer 2: Frontend Unit & Component Tests<br/>(Vitest + jsdom — typed IPC & browser-preview text diff fallbacks)"]
    Unit["Layer 1: Pure Rust Core Engine Unit Tests<br/>(cargo test — 42 tests across 5 crates, zero UI overhead)"]

    E2E --> IPC
    IPC --> UI
    UI --> Unit
```

| Layer | Runner / Framework | Execution Command | Milestone 2 Status |
| :--- | :--- | :--- | :--- |
| **Rust Engine & CLI Unit/Integration Tests** | Built-in `cargo test` | `cargo test -p comparepp-core -p comparepp-folder -p comparepp-diff -p comparepp-binary -p comparepp-cli` | **42 passed, 0 failed** |
| **Tauri Desktop Type & Contract Check** | `cargo check` | `cargo check -p comparepp-desktop` | **Passed (0 errors)** |
| **Frontend Unit Tests** | Vitest + jsdom | `cmd.exe /c "npm --prefix ui test"` | **8 passed, 0 failed** |
| **TypeScript Static Type Check & Build** | `tsc -b` + Vite | `cmd.exe /c "npm --prefix ui run build"` | **Passed (0 errors)** |
| **Code Coverage (Planned CI)** | `cargo-llvm-cov` (Rust) + `@vitest/coverage-v8` (UI) | CI pipeline per PR | Target ≥ 85% engine line coverage |

*(Note on Windows GNU toolchain: `cargo test --workspace` hits a MinGW PE DLL export-ordinal limit when linking `comparepp-desktop` as `cdylib`. Use `cargo check -p comparepp-desktop` under GNU, or switch to `stable-x86_64-pc-windows-msvc` + Visual Studio C++ Build Tools for full Tauri desktop linking.)*

---

## 2. Milestone 2 Automated Coverage Matrix

All 42 Rust tests and 8 Vitest tests currently passing in Milestone 2:

| Module | File | Function / Unit Under Test | Count | Scenarios Covered |
| :--- | :--- | :--- | :--- | :--- |
| `comparepp-core` | `src/lib.rs`, `error.rs`, `types.rs`, `detect.rs` | `app_info()`, `CompareError`, `SessionKind`, `detect_content_kind()`, `detect_line_ending()` | 9 | Engine metadata, error formatting, Serde `camelCase` JSON, text/binary/BOM sniffing, EOL detection |
| `comparepp-folder` | `src/lib.rs`, `scanner.rs`, `compare.rs`, `sync.rs` | `aggregate_directory_status()`, `compare_files()`, `plan_sync()`, `execute_sync()` | 15 | Folder comparison rules (`Metadata`, `Crc32`, `Blake3`, `BinaryByteByByte`), cancellation token, dry-run sync and safe execution |
| `comparepp-diff` | `src/lib.rs`, `encoding.rs`, `diff2way.rs` | `resolve_three_way_chunk()`, `profile_document()`, `decode_bytes()`, `save_text_file()`, `diff_text()`, `diff_files()`, `copy_hunk()` | 11 | 3-way truth table, empty/identical files, insert/delete/replace diffs, ignore whitespace/case/eol options, UTF-8 emoji safe inline spans, UTF-16 LE BOM decoding, left/right hunk copying, CRLF/LF file saving |
| `comparepp-binary` | `src/lib.rs` | `inspect_bytes()`, `diff_window()`, `clamp_page_request()` | 3 | LE/BE integer/float decoding, window diffs, EOF clamping |
| `comparepp-cli` | `src/main.rs` | `Cli::try_parse_from()` | 4 | `comparepp info --json`, `comparepp merge`, `comparepp folder`, and `comparepp diff <LEFT> <RIGHT> --ignore-whitespace --ignore-case --ignore-eol --json` |
| `ui` | `src/api/tauri.test.ts` | `isTauriRuntime`, `getAppInfo`, `pingEngine`, `sniffSample`, `compareFolders`, `planFolderSync`, `diffTextFiles`, `diffTextStrings` | 8 | Non-Tauri jsdom detection, metadata/echo/sniff, folder compare/sync previews, and browser-preview text diff contracts |

---

## 3. Planned Coverage Expansion (Milestone 2 Follow-ups & Milestones 3–4)

### Milestone 2 Follow-up Hardening
- **Performance benchmarks:** Benchmark 2-way Myers diffing on large 50,000-line source files.
- **UI edge cases:** Verify very long lines, horizontal scrolling behavior, and empty file handling in `TextCompareView`.

### Milestone 3 — Side-by-Side Hex / Binary Compare
- **Boundary & streaming tests:** Exact chunk-boundary mismatches, reading past EOF, 0-byte vs non-empty binary files.
- **Large-file smoke test:** Synthetic >100 MB binary pair and paged reading (`4096` byte window).
- **Atomic save test:** Patching bytes writes to sibling temp file and atomically swaps.

### Milestone 4 — 3-Way Merge & Git CLI
- **Merge suite:** Adjacent non-conflicting hunks, overlapping conflicting hunks, deletions vs modifications, identical concurrent edits.
- **CLI E2E harness:** Temporary Git repository (`git init`), branch conflict, `comparepp merge` and `comparepp diff`, exit codes (`0` vs `1`).

---

## 4. Quality Gates (Definition of Done per Milestone)

Before closing any milestone:
1. All Rust engine & CLI tests pass (`cargo test -p comparepp-core -p comparepp-folder -p comparepp-diff -p comparepp-binary -p comparepp-cli`) with zero failures.
2. `cargo check -p comparepp-desktop` completes with zero errors.
3. `cmd.exe /c "npm --prefix ui test"` passes all 8 Vitest suites.
4. `cmd.exe /c "npm --prefix ui run build"` completes strict TypeScript compilation (`tsc -b`) and Vite production bundling with zero errors.
5. Documentation in `docs/Milestone<N>/` (`README.md`, `TEST_PLAN.md`, and `modules/*.md`) is updated to match the implemented code.
