# Milestone 3 — Test Coverage Plan

> **Objective:** Verify the complete Milestone 3 side-by-side hex/binary engine (`comparepp-binary`), paged reading, 64KB chunk-boundary diff scanning, cancellation tokens, atomic byte-range patching (`copy_byte_range`), `comparepp diff --binary` CLI subcommand, Tauri binary IPC commands, and React `HexCompareView` + 10 Vitest tests while maintaining a fast and deterministic test suite.

---

## 1. Testing Pyramid & Tooling

```mermaid
flowchart TB
    E2E["Layer 4: End-to-End & CLI Integration<br/>(Binary file pairs, --binary flag, exit codes)"]
    IPC["Layer 3: Tauri State & Command Verification<br/>(Binary diff IPC handlers, binary_scan_cancel token, cargo check)"]
    UI["Layer 2: Frontend Unit & Component Tests<br/>(Vitest + jsdom — typed IPC & browser-preview binary diff fallbacks)"]
    Unit["Layer 1: Pure Rust Core Engine Unit Tests<br/>(cargo test — 50 tests across 5 crates, zero UI overhead)"]

    E2E --> IPC
    IPC --> UI
    UI --> Unit
```

| Layer | Runner / Framework | Execution Command | Milestone 3 Status |
| :--- | :--- | :--- | :--- |
| **Rust Engine & CLI Unit/Integration Tests** | Built-in `cargo test` | `cargo test -p comparepp-core -p comparepp-folder -p comparepp-diff -p comparepp-binary -p comparepp-cli` | **50 passed, 0 failed** |
| **Tauri Desktop Type & Contract Check** | `cargo check` | `cargo check -p comparepp-desktop` | **Passed (0 errors)** |
| **Frontend Unit Tests** | Vitest + jsdom | `cmd.exe /c "npm --prefix ui test -- --run"` | **10 passed, 0 failed** |
| **TypeScript Static Type Check & Build** | `tsc -b` + Vite | `cmd.exe /c "npm --prefix ui run build"` | **Passed (0 errors)** |
| **Code Coverage (Planned CI)** | `cargo-llvm-cov` (Rust) + `@vitest/coverage-v8` (UI) | CI pipeline per PR | Target ≥ 85% engine line coverage |

*(Note on Windows GNU toolchain: `cargo test --workspace` hits a MinGW PE DLL export-ordinal limit when linking `comparepp-desktop` as `cdylib`. Use `cargo check -p comparepp-desktop` under GNU, or switch to `stable-x86_64-pc-windows-msvc` + Visual Studio C++ Build Tools for full Tauri desktop linking.)*

---

## 2. Milestone 3 Automated Coverage Matrix

All 50 Rust tests and 10 Vitest tests currently passing in Milestone 3:

| Module | File | Function / Unit Under Test | Count | Scenarios Covered |
| :--- | :--- | :--- | :--- | :--- |
| `comparepp-core` | `src/lib.rs`, `error.rs`, `types.rs`, `detect.rs` | `app_info()`, `CompareError`, `SessionKind`, `detect_content_kind()`, `detect_line_ending()` | 9 | Engine metadata, error formatting, Serde `camelCase` JSON, text/binary/BOM sniffing, EOL detection |
| `comparepp-folder` | `src/lib.rs`, `scanner.rs`, `compare.rs`, `sync.rs` | `aggregate_directory_status()`, `compare_files()`, `plan_sync()`, `execute_sync()` | 15 | Folder comparison rules (`Metadata`, `Crc32`, `Blake3`, `BinaryByteByByte`), cancellation token, dry-run sync and safe execution |
| `comparepp-diff` | `src/lib.rs`, `encoding.rs`, `diff2way.rs` | `resolve_three_way_chunk()`, `profile_document()`, `decode_bytes()`, `save_text_file()`, `diff_text()`, `diff_files()`, `copy_hunk()` | 11 | 3-way truth table, empty/identical files, insert/delete/replace diffs, ignore whitespace/case/eol options, UTF-8 emoji safe inline spans, UTF-16 LE BOM decoding, left/right hunk copying, CRLF/LF file saving |
| `comparepp-binary` | `src/lib.rs`, `reader.rs`, `patch.rs` | `inspect_bytes()`, `diff_window()`, `clamp_page_request()`, `read_binary_page()`, `scan_binary_diff_map()`, `copy_byte_range()` | 10 | Little/Big Endianness integer & float decoding, short buffer handling, window diffs, EOF clamping, basic page reading, 64KB chunk-boundary diff scanning, cancellation token, empty vs non-empty binary diffs, atomic sibling temp-file byte patching |
| `comparepp-cli` | `src/main.rs` | `Cli::try_parse_from()` | 5 | `comparepp info --json`, `comparepp merge`, `comparepp folder`, `comparepp diff`, and `comparepp diff --binary --json` |
| `ui` | `src/api/tauri.test.ts` | `isTauriRuntime`, `getAppInfo`, `pingEngine`, `sniffSample`, `inspectSampleBytes`, `compareFolders`, `planFolderSync`, `diffTextFiles`, `scanBinaryDiff`, `readBinaryPage` | 10 | Non-Tauri jsdom detection, metadata/echo/sniff/inspect, folder compare/sync previews, text diff contracts, and binary page / diff scan browser preview mocks |

---

## 3. Planned Coverage Expansion (Milestone 3 Follow-ups & Milestone 4)

### Milestone 3 Follow-up Hardening
- **Large binary performance:** Benchmark `scan_binary_diff_map` on synthetic 500 MB binary files to measure throughput and memory overhead.
- **Hex view keyboard navigation:** Add arrow key pagination and direct byte editing in `HexCompareView`.

### Milestone 4 — 3-Way Merge & Git CLI
- **Merge suite:** Adjacent non-conflicting hunks, overlapping conflicting hunks, deletions vs modifications, identical concurrent edits.
- **CLI E2E harness:** Temporary Git repository (`git init`), branch conflict, `comparepp merge` and `comparepp diff`, exit codes (`0` vs `1`).

---

## 4. Quality Gates (Definition of Done per Milestone)

Before closing any milestone:
1. All Rust engine & CLI tests pass (`cargo test -p comparepp-core -p comparepp-folder -p comparepp-diff -p comparepp-binary -p comparepp-cli`) with zero failures (50 tests).
2. `cargo check -p comparepp-desktop` completes with zero errors.
3. `cmd.exe /c "npm --prefix ui test -- --run"` passes all 10 Vitest suites.
4. `cmd.exe /c "npm --prefix ui run build"` completes strict TypeScript compilation (`tsc -b`) and Vite production bundling with zero errors.
5. Documentation in `docs/Milestone<N>/` (`README.md`, `TEST_PLAN.md`, and `modules/*.md`) is updated to match the implemented code.
