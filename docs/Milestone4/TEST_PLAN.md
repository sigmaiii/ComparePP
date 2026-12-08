# Milestone 4 — Test Coverage Plan

> **Objective:** Verify the complete Milestone 4 3-way text merge engine (`comparepp-diff::merge3way`), `comparepp merge` CLI subcommand with `git mergetool` exit codes (`0`/`1`), Tauri 3-way merge IPC commands (`merge.rs`), and React 4-pane `MergeCompareView` + 12 Vitest tests while maintaining a fast and deterministic test suite.

---

## 1. Testing Pyramid & Tooling

```mermaid
flowchart TB
    E2E["Layer 4: End-to-End & CLI Integration<br/>(Git mergetool flow, merge command, exit codes 0/1)"]
    IPC["Layer 3: Tauri State & Command Verification<br/>(3-way merge IPC handlers, cargo check)"]
    UI["Layer 2: Frontend Unit & Component Tests<br/>(Vitest + jsdom — typed 3-way merge DTOs & browser mocks)"]
    Unit["Layer 1: Pure Rust Core Engine Unit Tests<br/>(cargo test — 59 tests across 5 crates, zero UI overhead)"]

    E2E --> IPC
    IPC --> UI
    UI --> Unit
```

| Layer | Runner / Framework | Execution Command | Milestone 4 Status |
| :--- | :--- | :--- | :--- |
| **Rust Engine & CLI Unit/Integration Tests** | Built-in `cargo test` | `cargo test -p comparepp-core -p comparepp-folder -p comparepp-diff -p comparepp-binary -p comparepp-cli` | **59 passed, 0 failed** |
| **Tauri Desktop Type & Contract Check** | `cargo check` | `cargo check -p comparepp-desktop` | **Passed (0 errors)** |
| **Frontend Unit Tests** | Vitest + jsdom | `cmd.exe /c "npm --prefix ui test -- --run"` | **12 passed, 0 failed** |
| **TypeScript Static Type Check & Build** | `tsc -b` + Vite | `cmd.exe /c "npm --prefix ui run build"` | **Passed (0 errors)** |
| **Code Coverage (Planned CI)** | `cargo-llvm-cov` (Rust) + `@vitest/coverage-v8` (UI) | CI pipeline per PR | Target ≥ 85% engine line coverage |

*(Note on Windows GNU toolchain: `cargo test --workspace` hits a MinGW PE DLL export-ordinal limit when linking `comparepp-desktop` as `cdylib`. Use `cargo check -p comparepp-desktop` under GNU, or switch to `stable-x86_64-pc-windows-msvc` + Visual Studio C++ Build Tools for full Tauri desktop linking.)*

---

## 2. Milestone 4 Automated Coverage Matrix

All 59 Rust tests and 12 Vitest tests currently passing in Milestone 4:

| Module | File | Function / Unit Under Test | Count | Scenarios Covered |
| :--- | :--- | :--- | :--- | :--- |
| `comparepp-core` | `src/lib.rs`, `error.rs`, `types.rs`, `detect.rs` | `app_info()`, `CompareError`, `SessionKind`, `detect_content_kind()`, `detect_line_ending()` | 9 | Engine metadata, error formatting, Serde `camelCase` JSON, text/binary/BOM sniffing, EOL detection |
| `comparepp-folder` | `src/lib.rs`, `scanner.rs`, `compare.rs`, `sync.rs` | `aggregate_directory_status()`, `compare_files()`, `plan_sync()`, `execute_sync()` | 15 | Folder comparison rules (`Metadata`, `Crc32`, `Blake3`, `BinaryByteByByte`), cancellation token, dry-run sync and safe execution |
| `comparepp-diff` | `src/lib.rs`, `encoding.rs`, `diff2way.rs`, `merge3way.rs` | `merge_three_way()`, `merge_files()`, `apply_conflict_choice()`, `resolve_three_way_chunk()`, `profile_document()`, `diff_text()` | 19 | Identical files, left-only/right-only changes, identical concurrent edits, non-conflicting changes, conflicts, conflict choice application, tempfile merge, 3-way truth table |
| `comparepp-binary` | `src/lib.rs`, `reader.rs`, `patch.rs` | `inspect_bytes()`, `diff_window()`, `clamp_page_request()`, `read_binary_page()`, `scan_binary_diff_map()`, `copy_byte_range()` | 10 | Little/Big Endianness decoding, short buffer handling, window diffs, EOF clamping, page reading, 64KB chunk diff scan, cancellation, atomic patching |
| `comparepp-cli` | `src/main.rs` | `Cli::try_parse_from()` | 6 | `comparepp info --json`, `comparepp merge <B> <L> <R> <O> [--json]`, `comparepp folder`, `comparepp diff`, `comparepp diff --binary --json` |
| `ui` | `src/api/tauri.test.ts` | `isTauriRuntime`, `getAppInfo`, `pingEngine`, `sniffSample`, `inspectSampleBytes`, `compareFolders`, `planFolderSync`, `diffTextFiles`, `scanBinaryDiff`, `readBinaryPage`, `mergeTextFiles`, `resolveMergeConflict` | 12 | Non-Tauri jsdom detection, metadata/echo/sniff/inspect, folder compare/sync, text diff contracts, binary page/diff scan mocks, and 3-way merge / conflict resolution browser preview mocks |

---

## 3. Planned Coverage Expansion (Milestone 4 Follow-ups & Milestone 5)

### Milestone 4 Follow-up Hardening
- **Git integration test harness:** Automated end-to-end integration test spawning a temporary Git repository, inducing a merge conflict, and invoking `git mergetool -t comparepp`.

### Milestone 5 — Final Polish, Packaging & Release
- **Production Desktop Installer:** MSI / DMG packaging via Tauri v2 bundler.
- **Performance Benchmarking:** Comparative memory and speed benchmarks against standard diff/merge tools.

---

## 4. Quality Gates (Definition of Done per Milestone)

Before closing any milestone:
1. All Rust engine & CLI tests pass (`cargo test -p comparepp-core -p comparepp-folder -p comparepp-diff -p comparepp-binary -p comparepp-cli`) with zero failures (59 tests).
2. `cargo check -p comparepp-desktop` completes with zero errors.
3. `cmd.exe /c "npm --prefix ui test -- --run"` passes all 12 Vitest suites.
4. `cmd.exe /c "npm --prefix ui run build"` completes strict TypeScript compilation (`tsc -b`) and Vite production bundling with zero errors.
5. Documentation in `docs/Milestone<N>/` (`README.md`, `TEST_PLAN.md`, and `modules/*.md`) is updated to match the implemented code.
