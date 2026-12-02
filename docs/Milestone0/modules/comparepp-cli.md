# Module: `comparepp-cli`

- **Path:** `crates/comparepp-cli/`
- **Crate Type:** Executable binary (`comparepp` / `comparepp.exe`)
- **Dependencies:** `anyhow`, `clap` (derive), `comparepp-core`, `serde_json`

---

## 1. Module Structure

```text
crates/comparepp-cli/
├── Cargo.toml
└── src/
    └── main.rs     # Declarative `clap` subcommands, output formatting, and exit-code control
```

---

## 2. Main Flows

### 2.1 Supported Subcommands
| Command | Milestone 0 Behavior | Target Behavior |
| :--- | :--- | :--- |
| `comparepp info [--json]` | Queries `comparepp_core::app_info()` and prints formatted or JSON engine metadata | Diagnostics & CI verification |
| `comparepp folder <LEFT> <RIGHT>` | Parses & validates arguments; prints Milestone 1 placeholder | Launches Folder Compare GUI session (or headless summary mode) |
| `comparepp diff <LEFT> <RIGHT>` | Parses & validates arguments; prints Milestone 2/3 placeholder | Opens Text or Hex Compare session; integrates with `git difftool` |
| `comparepp merge <BASE> <LOCAL> <REMOTE> <OUTPUT>` | Parses all 4 paths; prints Milestone 4 placeholder | Opens 3-Way Merge session; blocks until saved/closed for `git mergetool` |

### 2.2 Exit-Code Contract (For Git Integration)
`main()` explicitly returns `std::process::ExitCode` rather than `()` so ComparePP can enforce standard Unix/Git exit semantics from day one:
- `ExitCode::SUCCESS` (`0`): Command completed cleanly (or 3-way merge was saved by the user).
- `ExitCode::FAILURE` (`1`): Serialization/runtime failure, or (in Milestone 4) user cancelled a merge without saving—signaling Git with `trustExitCode = true` to abort the merge safely.

### 2.3 Why `clap` Derive Macros?
Using `#[derive(Parser)]` and `#[derive(Subcommand)]` keeps argument parsing declarative, self-documenting (`--help` and `--version` are auto-generated), and directly unit-testable via `Cli::try_parse_from([...])` without spawning child processes.
