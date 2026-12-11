# Milestone 7 — Test Coverage Plan

> **Objective:** Verify Milestone 7's Rust anchored diff engine (`AlignmentAnchor`, `normalize_anchors`, `preserve_trailing_empty_line`, segmented `diff_text`, anchor-aware `copy_hunk`), native Save-As IPC (`pick_save_path_cmd`), TypeScript anchor/drift/spacer layout helpers (`anchorUtils.ts`), upgraded anchored browser-preview diff mock (`tauri.ts`), and interactive CodeMirror 6 dual-editor UI (`TextCompareView.tsx`).

---

## 1. Testing Pyramid & Tooling

```mermaid
flowchart TB
    CI["Layer 4: Cross-Platform CI Verification<br/>(GitHub Actions matrix: Ubuntu, macOS, Windows)"]
    IPC["Layer 3: Tauri IPC & Desktop Shell Check<br/>(pick_save_path_cmd + anchored TextDiffOptions serialization)"]
    UI["Layer 2: Frontend Unit & Component Tests<br/>(Vitest + jsdom + @testing-library/react — 26 tests across 3 suites)"]
    Unit["Layer 1: Pure Rust Core Engine Unit Tests<br/>(cargo test — 71 tests across 6 crates, including 5 new anchored diff tests)"]

    CI --> IPC
    IPC --> UI
    UI --> Unit
```

| Layer | Runner / Framework | Execution Command | Milestone 7 Status |
| :--- | :--- | :--- | :--- |
| **Rust Engine & CLI Unit/Integration Tests** | Built-in `cargo test` | `cargo test --workspace --exclude comparepp-desktop` | **71 tests total** (66 prior + 5 new in `comparepp-diff`; verified via `cargo check --tests` locally, full run on CI)* |
| **Rust Non-Desktop Workspace & Test Type-Check** | `cargo check` | `cargo +stable-x86_64-pc-windows-gnu check --workspace --exclude comparepp-desktop --tests` | **Passed (0 errors, 0 warnings)** |
| **Frontend Unit & Component Tests** | Vitest + jsdom + RTL | `npm --prefix ui test` *(or `npm.cmd --prefix ui test` on restricted PowerShell)* | **26 passed, 0 failed (3 test files)** |
| **TypeScript Static Type Check & Bundle** | `tsc -b` + Vite 6 | `npm --prefix ui run build` | **Passed (0 errors)** |
| **Cross-Platform CI Pipeline** | GitHub Actions (`ci.yml`) | Automated on push/PR (Ubuntu, macOS, Windows) | **Configured** |

*\*Local Windows note: On machines without Visual Studio C++ Build Tools (`link.exe`) or MinGW-w64 `as.exe` for GNU `dlltool`, `cargo check --workspace --exclude comparepp-desktop --tests` validates compilation of all 5 pure-Rust crates and test suites, while full `cargo test` execution runs on MSVC Windows, macOS, Linux, and GitHub Actions CI.*

---

## 2. Milestone 7 New & Updated Automated Coverage Matrix

### 2.1 Rust Tests Added (`crates/comparepp-diff/src/lib.rs` — 5 New Tests, 24 Total in `comparepp-diff`)

| Test Name | Target | Scenarios Verified |
| :--- | :--- | :--- |
| `test_anchored_diff_forces_alignment_and_restarts_matching` | `diff_text` | Single anchor `(1, 2)` pairs `one` with `one` (`is_anchor: true`), isolates leading insert `zero`, and restarts matching cleanly for trailing lines. |
| `test_anchored_diff_multiple_segments` | `diff_text` | Multiple anchors `(1, 2)` and `(3, 4)` partition into 3 independent segments with accurate middle `Replace` (`B` vs `R`) and trailing `Equal` (`E`). |
| `test_normalize_anchors_filters_invalid_and_crossing` | `normalize_anchors` | Drops zero-based, out-of-bounds, and crossing anchors; preserves strictly monotonic valid pairs. |
| `test_preserve_trailing_empty_line_for_live_editor` | `diff_text` | Default (`false`) keeps backward-compatible `lines()` count; `preserve_trailing_empty_line: true` preserves trailing `""` line when pressing `Enter` at EOF. |
| `test_copy_hunk_with_anchors` | `copy_hunk` | Copies a `Replace` hunk cleanly inside an anchored, `preserve_trailing_empty_line` diff without corrupting surrounding anchored lines or doubling trailing newlines. |

### 2.2 Frontend Vitest Tests (`ui/` — 26 Total Tests Across 3 Suites)

| Suite | File | Test Count | Scenarios Covered |
| :--- | :--- | :---: | :--- |
| **IPC & Browser Preview Mocks** | `ui/src/api/tauri.test.ts` | **15** *(+1 new)* | Existing 14 IPC mock tests **plus** anchored `diffTextStrings` with `anchors` and `preserveTrailingEmptyLine: true`. |
| **Anchor, Drift & Spacer Layout Utils** | `ui/src/views/TextCompare/anchorUtils.test.ts` | **8** *(new)* | `normalizeAnchors` (bounds, sorting, crossing), `upsertAnchor` (crossing replacement), `removeAnchorAtLine`, `mapAnchorsThroughChanges` (real CodeMirror `EditorState` + `ChangeDesc` for insert above, delete above, delete pinned line, inline edit on pinned line), and `computeSideDiffLayout` (leading/middle spacers, anchor flags, inline spans, hunk gutter markers). |
| **Live Dual Editor Component** | `ui/src/views/TextCompare/TextCompareView.test.tsx` | **3** *(new)* | Immediate mounting of both editable CodeMirror 6 scratchpad panes (`Untitled (Scratchpad)`, `Save Left/Right As`), file comparison & Clear Scratchpad reset, and end-to-end two-click manual alignment pinning via gutter buttons (`Anchors: 0` → pending banner → `Anchors: 1` → `Clear Alignments` → `Anchors: 0`). |

---

## 3. Manual / Interactive Verification Checklist (Desktop & Browser Preview)

1. **Fileless Scratchpad Compare:** Open Text Compare (`Ctrl+2`), paste different multi-line snippets directly into Left and Right panes without choosing any files → verify live highlights, inline character spans, and phantom spacer blocks update automatically.
2. **Mixed Mode:** Browse & load a file on disk into one side and paste modified text into the other → verify diffing and hunk copy arrows (`→` / `←`) work cleanly.
3. **Manual Alignment Pinning & Restart:** Click gutter `○` on Left line `N`, verify amber instruction banner appears, click Right line `M` → verify line `N` and line `M` align horizontally with sky-blue pin (`●`) and matching restarts cleanly below them.
4. **Anchor Drift While Typing:** With `(N, M)` pinned, press `Enter` above line `N` in Left pane → verify the pin shifts automatically to `(N+1, M)` without breaking alignment; delete the pinned line → verify the pin is cleanly removed.
5. **Save As & Undo/Redo:** Click **Save Left As** on an untitled buffer (verify native `rfd` save dialog in Tauri / file download in browser preview), copy a hunk, and verify Undo/Redo restores both text and alignment pins.
6. **Theme Parity:** Toggle Dark ↔ Light mode and verify both CodeMirror 6 panes, diff line colors, inline highlights, and phantom spacers remain crisp and legible.
