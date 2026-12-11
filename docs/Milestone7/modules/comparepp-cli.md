# Module: `comparepp-cli` (Milestone 7 Compatibility Update)

- **Path:** `crates/comparepp-cli/`
- **Crate Type:** Rust binary (`comparepp`)
- **Dependencies:** `clap`, `serde_json`, `comparepp-core`, `comparepp-folder`, `comparepp-diff`, `comparepp-binary`

---

## 1. Milestone 7 Changes

- Updated `TextDiffOptions` construction in `crates/comparepp-cli/src/main.rs` (`Commands::Diff`) to include `..Default::default()`, keeping the CLI forward-compatible with Milestone 7's new `anchors` and `preserve_trailing_empty_line` fields while retaining standard POSIX line-splitting behavior (`preserve_trailing_empty_line: false`) for terminal and Git `difftool` invocations.
