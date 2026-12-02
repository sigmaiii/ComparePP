# Milestone 0 — Test Coverage Plan

> **Objective:** Establish a fast, layered, automated test foundation from Milestone 0 so every new diff algorithm, binary reader, folder sync operation, and UI interaction is verified continuously as ComparePP grows.

---

## 1. Testing Pyramid & Tooling

```mermaid
flowchart TB
    E2E["Layer 4: End-to-End & CLI Integration<br/>(Real temp dirs, large binary fixtures, git difftool/mergetool)"]
    IPC["Layer 3: Tauri State & Command Tests<br/>(AppState concurrency, serialization contract verification)"]
    UI["Layer 2: Frontend Unit & Component Tests<br/>(Vitest + React Testing Library + jsdom)"]
    Unit["Layer 1: Pure Rust Core Engine Unit Tests<br/>(cargo test --workspace — fast, deterministic, zero UI overhead)"]

    E2E --> IPC
    IPC --> UI
    UI --> Unit
```

| Layer | Runner / Framework | Execution Command | Speed Target |
| :--- | :--- | :--- | :--- |
| **Rust Engine & CLI Unit Tests** | Built-in `cargo test` | `cargo test --workspace` | < 2 seconds |
| **Frontend Unit & Component Tests** | Vitest + Testing Library + jsdom | `npm --prefix ui run test` | < 3 seconds |
| **TypeScript Static Type Check** | `tsc -b` (strict mode) | `npm --prefix ui run build` | < 3 seconds |
| **Rust Static & Lint Checks** | `cargo clippy` / `cargo check` | `cargo clippy --workspace --all-targets` | < 5 seconds |
| **Code Coverage (Planned CI)** | `cargo-llvm-cov` (Rust) + `@vitest/coverage-v8` (UI) | CI pipeline per PR | Target ≥ 85% engine line coverage |

---

## 2. Milestone 0 Automated Coverage Matrix

Every module scaffolded in Milestone 0 ships with deterministic unit tests covering happy paths, boundary conditions, and serialization contracts:

| Module | File | Function / Unit Under Test | Scenarios Covered |
| :--- | :--- | :--- | :--- |
| `comparepp-core` | `src/lib.rs` | `app_info()` | Populates name, non-empty semver, OS platform, and all 4 expected capabilities |
| `comparepp-core` | `src/error.rs` | `CompareError::OutOfBounds` | Formats human-readable `Display` error string accurately |
| `comparepp-core` | `src/types.rs` | `SessionKind` Serde JSON | Verifies `camelCase` serialization (`SessionKind::Binary` -> `"binary"`) |
| `comparepp-core` | `src/detect.rs` | `detect_content_kind()` | Empty slice -> Text; UTF-8 code -> Text; PNG NUL byte -> Binary; UTF-16 LE BOM with NULs -> Text; >30% ASCII control bytes -> Binary |
| `comparepp-core` | `src/detect.rs` | `detect_line_ending()` | Empty/single-line -> `None`; Unix `\n` -> `Lf`; Windows `\r\n` -> `Crlf`; Legacy `\r` -> `Cr`; mixed `\r\n` + `\n` -> `Mixed` |
| `comparepp-folder` | `src/lib.rs` | `aggregate_directory_status()` | Empty/all-identical -> `Identical`; `Error` highest priority; `TypeMismatch` over orphans; mixed `LeftOnly`+`RightOnly` -> `Different`; single-side orphan preserves direction |
| `comparepp-folder` | `src/lib.rs` | `validate_root_path()` | Rejects empty root paths with `CompareError::InvalidPath`; accepts valid paths |
| `comparepp-diff` | `src/lib.rs` | `resolve_three_way_chunk()` | Exhaustive 5-branch 3-way truth table (`Unchanged`, `BothIdentical`, `TakeLeft`, `TakeRight`, `Conflict`) |
| `comparepp-diff` | `src/lib.rs` | `TextDiffOptions::default()` / `profile_document()` | Strict comparison defaults (`false` for all ignore flags); profiles text & CRLF sample via `comparepp-core` |
| `comparepp-binary` | `src/lib.rs` | `inspect_bytes()` | Little vs. Big Endian `u16`/`u32` decoding; short 4-byte buffer safely yields `None` for 8-byte fields (`u64`/`f64`) |
| `comparepp-binary` | `src/lib.rs` | `diff_window()` / `clamp_page_request()` | Single differing byte, mismatched buffer lengths, identical buffers; clamps reads near EOF and returns `CompareError::OutOfBounds` past EOF |
| `comparepp-cli` | `src/main.rs` | `Cli::try_parse_from()` | Parses `comparepp info --json` and 4-argument `comparepp merge` invocations |
| `src-tauri` | `src/state.rs` | `AppState` | Atomic IPC call counter increments; recent-sessions push order and deduplication |
| `ui` | `src/api/tauri.test.ts` | `isTauriRuntime`, `getAppInfo`, `pingEngine`, `sniffSample` | Non-Tauri jsdom detection; fallback app metadata; echo response; binary NUL detection |

---

## 3. Planned Coverage Expansion by Milestone

### Milestone 1 — Folder Compare & Binary Verification
- **Integration tests using `tempfile::TempDir`:**
  - Nested directory trees with identical files, modified files, same-size/different-byte binary files, `LeftOnly`/`RightOnly` orphans, and file-vs-directory `TypeMismatch`.
  - Rule matrix: verify `Metadata` vs `Crc32` vs `Blake3` vs `BinaryByteByByte` agree on content diffs and diverge as expected when timestamps are tweaked without content changes.
  - Cancellation test: flip `Arc<AtomicBool>` mid-scan and assert `CompareError::Cancelled`.
  - Sync dry-run vs execution tests: verify dry-run never mutates disk; verify mirror/update actions copy accurately and route deletes cleanly.
- **Windows-specific edge cases:** Case-insensitive path matching, read-only attribute handling, and locked-file graceful `EntryStatus::Error` reporting without aborting the scan.

### Milestone 2 — Side-by-Side Text Compare
- **Corpus & edge-case tests:** Empty files, files with no trailing newline, mixed `CRLF`/`LF` with `ignore_line_endings` on/off, UTF-16 LE/BE and Windows-1252 decoding, multi-byte UTF-8 emojis/CJK intra-line char diffs (ensuring no UTF-8 char-boundary panics).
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
1. `cargo test --workspace` passes with zero failures and zero compiler warnings.
2. `npm --prefix ui run test` passes all Vitest suites.
3. `npm --prefix ui run build` completes strict TypeScript compilation (`tsc -b`) and Vite production bundling with zero errors.
4. Any newly added public Rust module has corresponding documentation updated in `docs/Milestone<N>/`.
