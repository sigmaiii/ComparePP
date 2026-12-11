# Module: `src-tauri` (Milestone 7 Desktop Shell & Save-As IPC)

- **Path:** `src-tauri/`
- **Crate Type:** Tauri v2 application (`comparepp-desktop` binary + library)
- **Dependencies:** `tauri` v2, `rfd`, `serde`, `serde_json`, `comparepp-core`, `comparepp-folder`, `comparepp-diff`, `comparepp-binary`

---

## 1. Milestone 7 IPC Changes

### 1.1 Native Save-As Dialog (`commands/system.rs` & `lib.rs`)
Added `pick_save_path_cmd` to support saving untitled scratchpad buffers created by pasting/typing text into `TextCompareView` with no file loaded:

| Command Name | Parameters | Return Type | Underlying Engine |
| :--- | :--- | :--- | :--- |
| `pick_save_path_cmd` | `title: Option<String>, default_name: Option<String>` | `Result<Option<String>, String>` | `tauri::async_runtime::spawn_blocking` + `rfd::FileDialog::new().save_file()` |

Registered in `src-tauri/src/lib.rs` alongside `commands::system::pick_path_cmd`.

### 1.2 Anchored Diff Pass-Through (`commands/text_diff.rs`)
Because `diff_text_files_cmd`, `diff_text_strings_cmd`, and `copy_text_hunk_cmd` already accept `options: Option<TextDiffOptions>` and forward directly to `comparepp_diff`, Milestone 7's `anchors` and `preserve_trailing_empty_line` fields work end-to-end across Tauri IPC with zero breaking changes to existing command signatures.
