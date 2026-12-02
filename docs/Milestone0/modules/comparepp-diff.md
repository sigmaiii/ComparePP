# Module: `comparepp-diff`

- **Path:** `crates/comparepp-diff/`
- **Crate Type:** Pure Rust library (`rlib`)
- **Dependencies:** `comparepp-core`, `serde`

---

## 1. Module Structure

```text
crates/comparepp-diff/
├── Cargo.toml
└── src/
    └── lib.rs      # 2-way aligned row DTOs, diff options, and 3-way merge chunk resolver
```

In Milestones 2 and 4, `src/` will expand into:
- `two_way.rs` — Myers/Patience diffing via `similar`, aligned visual row builder, and intra-line word/char span highlighting.
- `three_way.rs` — full document-level 3-way diff partitioning (`Base -> Left` and `Base -> Right`) feeding into `resolve_three_way_chunk`.

---

## 2. Main Flows

### 2.1 Side-by-Side Alignment Flow (`AlignedRow`)
Side-by-side diff viewers must keep unchanged anchor lines horizontally aligned across Left and Right panes even when one file has extra inserted or deleted lines.
- `AlignedRow` models every visual row with `left_line_number: Option<usize>`, `right_line_number: Option<usize>`, `left_text: Option<String>`, and `right_text: Option<String>`.
- An insertion on the right yields `left_line_number: None, left_text: None` so the frontend renders a shaded phantom spacer row on the left, ensuring 1:1 synchronized scrolling.

### 2.2 Configurable Sensitivity (`TextDiffOptions`)
`TextDiffOptions` defaults to strict comparison (`ignore_whitespace: false`, `ignore_line_endings: false`, `ignore_case: false`) via `#[derive(Default)]`. When toggled in the UI, normalization happens in Rust before diffing while original raw lines remain preserved for display and saving.

---

## 3. Algorithm Worth Describing: 3-Way Merge Truth Table (`resolve_three_way_chunk`)

When merging two divergent edits (`Left` / *Ours* and `Right` / *Theirs*) against their common ancestor (`Base`), every aligned region reduces to a 5-state truth table:

| Condition | Meaning | `MergeResolution` |
| :--- | :--- | :--- |
| `left == right && left == base` | Neither side touched this region | `Unchanged` |
| `left == right && left != base` | Both sides independently made the exact same edit | `BothIdentical` (auto-merged) |
| `left == base && right != base` | Only Right modified this region | `TakeRight` (auto-merged) |
| `right == base && left != base` | Only Left modified this region | `TakeLeft` (auto-merged) |
| `left != base && right != base && left != right` | Divergent concurrent edits | `Conflict` (requires user choice) |

```mermaid
flowchart TD
    In["(base, left, right)"] --> EqLR{"left == right?"}
    EqLR -- Yes --> EqLB{"left == base?"}
    EqLB -- Yes --> Unch["MergeResolution::Unchanged"]
    EqLB -- No --> Both["MergeResolution::BothIdentical"]
    EqLR -- No --> OnlyR{"left == base?"}
    OnlyR -- Yes --> TakeR["MergeResolution::TakeRight"]
    OnlyR -- No --> OnlyL{"right == base?"}
    OnlyL -- Yes --> TakeL["MergeResolution::TakeLeft"]
    OnlyL -- No --> Conf["MergeResolution::Conflict"]
```

Isolating this pure truth table in Milestone 0 lets us verify all five branches exhaustively before layering document hunk partitioning on top in Milestone 4.
