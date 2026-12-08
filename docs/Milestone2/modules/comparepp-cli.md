# Module: `comparepp-cli` (Milestone 2 Terminal Binary)

- **Path:** `crates/comparepp-cli/`
- **Crate Type:** Executable binary (`comparepp` / `comparepp.exe`)
- **Dependencies:** `clap` (derive), `comparepp-core`, `comparepp-folder`, `comparepp-diff`, `serde_json`

---

## 1. Module Structure

```text
crates/comparepp-cli/
├── Cargo.toml
└── src/
    └── main.rs     # Declarative `clap` subcommands (`info`, `folder`, `diff`, `merge`), JSON serialization, and exit codes
```

---

## 2. Main Flows & Subcommands

### 2.1 Supported Subcommands in Milestone 2
| Command | Behavior |
| :--- | :--- |
| `comparepp info [--json]` | Queries `comparepp_core::app_info()` and prints engine metadata. |
| `comparepp folder <LEFT> <RIGHT> [--rule <RULE>] [--json]` | Executes recursive folder scan using `comparepp-folder`. |
| `comparepp diff <LEFT> <RIGHT> [--ignore-whitespace] [--ignore-case] [--ignore-eol] [--json]` | Fully implemented in Milestone 2. Executes 2-way text diff using `comparepp-diff`, outputs aligned diff rows or formatted JSON, and sets appropriate exit codes. |
| `comparepp merge <BASE> <LOCAL> <REMOTE> <OUTPUT>` | Scheduled for Milestone 4. |

### 2.2 Exit-Code Contract
`main()` returns `std::process::ExitCode`:
- `ExitCode::SUCCESS` (`0`): Command completed successfully with no differences or errors.
- `ExitCode::FAILURE` (`1`): Folder or text comparison found differences, mismatches, errors, or encountered an execution failure.

---

## 3. Unit Test Coverage (4 Tests)
`comparepp-cli` includes 4 unit tests using `Cli::try_parse_from`:
1. `parses_info_json_flag`
2. `parses_merge_four_paths`
3. `parses_folder_command_with_options`
4. `parses_diff_command_with_options`
