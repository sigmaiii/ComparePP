# Module: `comparepp-cli` (Milestone 3 Terminal Binary)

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

### 2.1 Supported Subcommands in Milestone 3
| Command | Behavior |
| :--- | :--- |
| `comparepp info [--json]` | Queries `comparepp_core::app_info()` and prints engine metadata. |
| `comparepp folder <LEFT> <RIGHT> [--rule <RULE>] [--json]` | Executes recursive folder scan using `comparepp-folder`. |
| `comparepp diff <LEFT> <RIGHT> [--ignore-whitespace] [--ignore-case] [--ignore-eol] [--binary] [--json]` | Compares two files side by side. When `--binary` is passed, invokes `comparepp-binary::scan_binary_diff_map`, displaying binary diff summaries and ranges or structured JSON. |
| `comparepp merge <BASE> <LOCAL> <REMOTE> <OUTPUT>` | Scheduled for Milestone 4. |

### 2.2 Exit-Code Contract
`main()` returns `std::process::ExitCode`:
- `ExitCode::SUCCESS` (`0`): Command completed successfully with no differences, identical contents, or errors.
- `ExitCode::FAILURE` (`1`): Folder, text, or binary comparison found differences, mismatches, errors, or encountered execution failure.

---

## 3. Unit Test Coverage (5 Tests)
`comparepp-cli` includes 5 unit tests using `Cli::try_parse_from`:
1. `parses_info_json_flag`
2. `parses_merge_four_paths`
3. `parses_folder_command_with_options`
4. `parses_diff_command_with_options`
5. `parses_diff_binary_command`
