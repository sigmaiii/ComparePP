# Milestone 1 — Test Coverage Plan

> **Objective:** Verify the complete Milestone 1 Folder Comparison Engine, streaming binary/hash rules, dry-run & safe sync execution, CLI `folder` subcommand, Tauri IPC state/commands, and React Folder Compare UI while keeping the test pyramid fast and deterministic.

---

## 1. Testing Pyramid & Tooling

```mermaid
flowchart TB
    E2E["Layer 4: End-to-End & CLI Integration<br/>(TempDir folder trees, sync execution, comparepp folder exit codes)"]
    IPC["Layer 3: Tauri State & Command Verification<br/>(AppState AtomicBool cancel token, cargo check -p comparepp-desktop)"]
    UI["Layer 2: Frontend Unit & Component Tests<br/>(Vitest + jsdom — typed IPC & browser-preview fallbacks)"]
    Unit["Layer 1: Pure Rust Core Engine Unit Tests<br/>(cargo test — 33 tests across 5 crates, zero UI overhead)"]

    E2E --> IPC
    IPC --> UI
    UI --> Unit
```

| Layer | Runner / Framework | Execution Command | Milestone 1 Status |
| :--- | :--- | :--- | :--- |
| **Rust Engine & CLI Unit/Integration Tests** | Built-in `cargo test` | `cargo test -p comparepp-core -p comparepp-folder -p comparepp-diff -p comparepp-binary -p comparepp-cli` | **33 passed, 0 failed** |
| **Tauri Desktop Type & Contract Check** | `cargo check` | `cargo check -p comparepp-desktop` | **Passed (0 errors)** |
| **Frontend Unit Tests** | Vitest + jsdom | `npm --prefix ui test` | **6 passed, 0 failed** |
| **TypeScript Static Type Check & Build** | `tsc -b` + Vite | `npm --prefix ui run build` | **Passed (0 errors)** |
| **Code Coverage (Planned CI)** | `cargo-llvm-cov` (Rust) + `@vitest/coverage-v8` (UI) | CI pipeline per PR | Target ≥ 85% engine line coverage |

*(Note on Windows GNU toolchain: `cargo test --workspace` hits a MinGW PE DLL export-ordinal limit when linking `comparepp-desktop` as `cdylib`. Use `cargo check -p comparepp-desktop` under GNU, or switch to `stable-x86_64-pc-windows-msvc` + Visual Studio C++ Build Tools for full Tauri desktop linking.)*

---

## 2. Milestone 1 Automated Coverage Matrix

All 33 Rust tests and 6 Vitest tests currently passing in Milestone 1:

| Module | File | Function / Unit Under Test | Count | Scenarios Covered |
| :--- | :--- | :--- | :---: | :--- |
| `comparepp-core` | `src/lib.rs`, `error.rs`, `types.rs`, `detect.rs` | `app_info()`, `CompareError`, `SessionKind`, `detect_content_kind()`, `detect_line_ending()` | 9 | Engine metadata, error formatting, Serde `camelCase` JSON, text/binary/BOM sniffing, LF/CRLF/CR/Mixed/None EOL detection |
| `comparepp-folder` | `src/lib.rs` | `aggregate_directory_status()`, `validate_root_path()` | 4 | Priority bubbling (`Error` > `TypeMismatch` > `Different` / mixed orphans > single-side orphan > `Identical`); empty vs valid root path validation |
| `comparepp-folder` | `src/compare.rs` | `compare_files()` (`Metadata`, `Crc32`, `Blake3`, `BinaryByteByByte`) | 10 | Identical & differing files across all 4 rules; size-mismatch short-circuiting; `AtomicBool` cancellation returning `CompareError::Cancelled` |
| `comparepp-folder` | `src/sync.rs` | `plan_sync()`, `execute_sync()` | 1 | End-to-end `tempfile::tempdir()` `MirrorLeftToRight`: copies `LeftOnly`, overwrites `Different`, deletes `RightOnly` orphans, leaves `Identical` untouched |
| `comparepp-diff` | `src/lib.rs` | `resolve_three_way_chunk()`, `TextDiffOptions`, `profile_document()` | 3 | 5-branch 3-way truth table; strict diff defaults; text + CRLF profiling |
| `comparepp-binary` | `src/lib.rs` | `inspect_bytes()`, `diff_window()`, `clamp_page_request()` | 3 | LE/BE integer/float decoding & short-buffer `None` safety; mismatched-length window diff; EOF clamping & `OutOfBounds` error |
| `comparepp-cli` | `src/main.rs` | `Cli::try_parse_from()` | 3 | `comparepp info --json`, `comparepp merge` (4 paths), and `comparepp folder <LEFT> <RIGHT> --rule ... --json` |
| `ui` | `src/api/tauri.test.ts` | `isTauriRuntime`, `getAppInfo`, `pingEngine`, `sniffSample`, `compareFolders`, `planFolderSync` | 6 | Non-Tauri jsdom detection; fallback metadata/echo/sniff; Milestone 1 `compareFolders` and `planFolderSync` browser-preview contracts |

---

## 3. Planned Coverage Expansion (Milestone 1 Follow-ups & Milestones 2–4)

### Milestone 1 Follow-up Hardening
- **Scanner integration tests (`comparepp-folder/src/scanner.rs`):**
  - Nested directory trees verifying `include_globs`/`exclude_globs`, `TypeMismatch` (file vs directory), and bottom-up status bubbling.
  - Windows-specific edge cases: case-insensitive path keys, locked-file graceful `EntryStatus::Error` reporting without aborting the scan.
- **UI component tests:** React Testing Library tests for `FolderCompareView` filter tabs (`All` / `Diffs Only` / `Same` / `Orphans`), search box, and Sync Preview modal state transitions.

### Milestone 2 — Side-by-Side Text Compare
- **Corpus & edge-case tests:** Empty files, files with no trailing newline, mixed `CRLF`/`LF` with `ignore_line_endings` on/off, UTF-16 LE/BE and Windows-1252 decoding, multi-byte UTF-8 emojis/CJK intra-line char diffs (no UTF-8 char-boundary panics).
- **Performance test:** Benchmark diffing two 100,000-line files under strict time/memory budgets.
- **UI tests:** Verify hunk copy Left ↔ Right updates document state and dirty flag.

### Milestone 3 — Side-by-Side Hex / Binary Compare
- **Boundary & streaming tests:** Exact chunk-boundary mismatches (e.g., byte `65535` vs `65536`), reading past EOF, 0-byte vs non-empty binary files.
- **Large-file smoke test:** Generate a sparse/synthetic >100 MB test pair and verify paged reading (`4096` byte window) stays constant in memory and latency.
- **Atomic save test:** Patching bytes writes to a sibling temporary file and atomically swaps so crashes cannot corrupt user binaries.

### Milestone 4 — 3-Way Merge & Git CLI
- **Merge suite:** Adjacent non-conflicting hunks, overlapping conflicting hunks, deletions vs modifications, and identical concurrent edits.
- **CLI E2E harness:** Spin up a temporary Git repository (`git init`), create a branch conflict, invoke `comparepp merge` and `comparepp diff`, and verify exit codes (`0` vs `1`) and merged file output.

---

## 4. Quality Gates (Definition of Done per Milestone)

Before closing any milestone:
1. All Rust engine & CLI tests pass (`cargo test -p comparepp-core -p comparepp-folder -p comparepp-diff -p comparepp-binary -p comparepp-cli`) with zero failures.
2. `cargo check -p comparepp-desktop` (or full `cargo test --workspace` on MSVC) completes with zero errors.
3. `npm --prefix ui test` passes all Vitest suites.
4. `npm --prefix ui run build` completes strict TypeScript compilation (`tsc -b`) and Vite production bundling with zero errors.
5. Documentation in `docs/Milestone<N>/` (`README.md`, `TEST_PLAN.md`, and `modules/*.md`) is updated to match the implemented code.
