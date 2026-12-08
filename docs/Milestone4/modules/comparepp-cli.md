# Module: `comparepp-cli` (Milestone 4 Terminal Binary & Git Mergetool Integration)

- **Path:** `crates/comparepp-cli/`
- **Crate Type:** Executable binary (`comparepp` / `comparepp.exe`)
- **Dependencies:** `clap` (derive), `comparepp-core`, `comparepp-folder`, `comparepp-diff`, `comparepp-binary`, `serde_json`

---

## 1. Module Structure

```text
crates/comparepp-cli/
├── Cargo.toml
└── src/
    └── main.rs     # Declarative `clap` subcommands (`info`, `folder`, `diff`, `merge`), JSON output, and exit codes
```

---

## 2. Main Flows & Subcommands

### 2.1 Supported Subcommands in Milestone 4
| Command | Behavior |
| :--- | :--- |
| `comparepp info [--json]` | Queries `comparepp_core::app_info()` and prints engine metadata. |
| `comparepp folder <LEFT> <RIGHT> [--rule <RULE>] [--json]` | Executes recursive folder scan using `comparepp-folder`. |
| `comparepp diff <LEFT> <RIGHT> [--ignore-whitespace] [--ignore-case] [--ignore-eol] [--binary] [--json]` | Compares two files side by side or binary diff via `--binary`. |
| `comparepp merge <BASE> <LOCAL> <REMOTE> <OUTPUT> [--json]` | Executes 3-way merge using `comparepp-diff::merge3way::merge_files`, writes resolved output, and integrates with `git mergetool`. |

### 2.2 Git Mergetool Exit-Code Contract
`main()` returns `std::process::ExitCode`:
- **`ExitCode::SUCCESS` (`0`)**: Command completed successfully, merge resolved without conflicts, or files are identical.
- **`ExitCode::FAILURE` (`1`)**: Unresolved merge conflicts remain, I/O errors occurred, or execution failed.

---

## 3. Unit Test Coverage (6 Tests)
`comparepp-cli` includes 6 unit tests using `Cli::try_parse_from`:
1. `parses_info_json_flag`
2. `parses_folder_command_with_options`
3. `parses_diff_command_with_options`
4. `parses_diff_binary_command`
5. `parses_merge_command_with_json_flag`
6. `parses_merge_four_paths`
