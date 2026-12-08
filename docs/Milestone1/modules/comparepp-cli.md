# Module: `comparepp-cli` (Milestone 1 Terminal Binary)

- **Path:** `crates/comparepp-cli/`
- **Crate Type:** Executable binary (`comparepp` / `comparepp.exe`)
- **Dependencies:** `clap` (derive), `comparepp-core`, `comparepp-folder`, `serde_json`

---

## 1. Module Structure

```text
crates/comparepp-cli/
├── Cargo.toml
└── src/
    └── main.rs     # Declarative `clap` subcommands, folder comparison execution, JSON serialization, and exit codes
```

---

## 2. Main Flows & Subcommands

### 2.1 Supported Subcommands in Milestone 1
| Command | Behavior |
| :--- | :--- |
| `comparepp info [--json]` | Queries `comparepp_core::app_info()` and prints engine metadata. |
| `comparepp folder <LEFT> <RIGHT> [--rule <RULE>] [--json]` | Fully implemented in Milestone 1. Executes recursive folder scan using `comparepp-folder`, supports rules (`metadata`, `crc32`, `blake3`, `binary`), outputs formatted text or JSON, and sets appropriate exit codes. |
| `comparepp diff <LEFT> <RIGHT>` | Scheduled for Milestone 2/3. |
| `comparepp merge <BASE> <LOCAL> <REMOTE> <OUTPUT>` | Scheduled for Milestone 4. |

### 2.2 Exit-Code Contract
`main()` returns `std::process::ExitCode`:
- `ExitCode::SUCCESS` (`0`): Command completed successfully with no differences or errors.
- `ExitCode::FAILURE` (`1`): Folder comparison found differences, mismatches, errors, or encountered an execution failure.

---

## 3. Unit Test Coverage (3 Tests)
`comparepp-cli` includes 3 unit tests using `Cli::try_parse_from`:
1. `parses_info_json_flag`
2. `parses_merge_four_paths`
3. `parses_folder_command_with_options`
