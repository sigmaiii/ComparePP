# Module: `comparepp-cli` (Milestone 5 Terminal CLI & Git Integration)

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

## 2. Supported Subcommands & Git Integration
- `comparepp info [--json]`
- `comparepp folder <LEFT> <RIGHT> [--rule <RULE>] [--json]`
- `comparepp diff <LEFT> <RIGHT> [--ignore-whitespace] [--ignore-case] [--binary] [--json]`
- `comparepp merge <BASE> <LOCAL> <REMOTE> <OUTPUT> [--json]` (`git mergetool` integration with standard exit codes `0` success, `1` conflict/error).
