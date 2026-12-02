# Module: `comparepp-core`

- **Path:** `crates/comparepp-core/`
- **Crate Type:** Pure Rust library (`rlib`)
- **Dependencies:** `serde`, `thiserror` (zero UI, zero async runtime, zero OS-specific crates)

---

## 1. Module Structure

```text
crates/comparepp-core/
├── Cargo.toml
└── src/
    ├── lib.rs      # Public API re-exports + `app_info()` engine metadata
    ├── error.rs    # Unified `CompareError` enum & `Result<T>` alias
    ├── types.rs    # Shared Serde DTOs (`AppInfo`, `SessionKind`, `ContentKind`, `LineEnding`)
    └── detect.rs   # Allocation-free binary/text sniffing & line-ending detection
```

---

## 2. Main Flows

### 2.1 Shared Domain & Error Propagation Flow
1. Every engine crate (`comparepp-folder`, `comparepp-diff`, `comparepp-binary`) imports `comparepp_core::{CompareError, Result}`.
2. Low-level standard library I/O failures automatically convert into `CompareError::Io` via `#[from] std::io::Error`, or get wrapped with a `PathBuf` into `CompareError::IoWithPath` so the user always sees *which* file failed (e.g., locked file or permission denied on Windows).
3. Shared DTOs (`types.rs`) derive `Serialize` and `Deserialize` with `#[serde(rename_all = "camelCase")]`, ensuring one single source of truth across Rust, Tauri IPC JSON, and `comparepp-cli --json`.

### 2.2 File Classification Flow
When opening any file pair (from Folder Compare double-click or CLI `comparepp diff`), ComparePP reads a small leading sample (up to 8 KB) and passes `&[u8]` into:
1. `detect_content_kind(sample)` → routes the file automatically to **Text Compare** (`ContentKind::Text`) or **Hex / Binary Compare** (`ContentKind::Binary`).
2. `detect_line_ending(sample)` → records the file's original `LF`/`CRLF`/`CR`/`Mixed` convention so Milestone 2 editing can preserve line endings cleanly on save.

---

## 3. Algorithms Worth Describing

### 3.1 BOM-Aware Binary vs. Text Sniffing (`detect_content_kind`)

Naively checking "does this file contain a `0x00` NUL byte?" misclassifies valid **UTF-16** and **UTF-32** text files (common on Windows) as binary because every ASCII character in UTF-16 has a `0x00` high byte.

Our algorithm resolves this in $O(\min(N, 8192))$ time and $O(1)$ space:

```mermaid
flowchart TD
    Start["Input: sample: &[u8]"] --> Empty{"sample.is_empty()?"}
    Empty -- Yes --> TextOut["Return ContentKind::Text"]
    Empty -- No --> Bom{"Starts with UTF-32 or UTF-16 BOM?<br/>(00 00 FE FF / FF FE 00 00 / FF FE / FE FF)"}
    Bom -- Yes --> TextOut
    Bom -- No --> StripUtf8["Strip optional UTF-8 BOM (EF BB BF)<br/>Slice first 8,192 bytes"]
    StripUtf8 --> Loop["For each byte in window"]
    Loop --> IsNul{"byte == 0x00?"}
    IsNul -- Yes --> BinOut["Return ContentKind::Binary (short-circuit)"]
    IsNul -- No --> IsCtrl{"byte < 0x20 and NOT in {\\t, \\n, \\r, 0x0C, 0x1B}?"}
    IsCtrl -- Yes --> Inc["suspicious_control_bytes += 1"]
    IsCtrl -- No --> Next["Continue"]
    Inc --> Next
    Next --> Ratio{"suspicious * 10 > window.len() * 3<br/>(> 30% control bytes)?"}
    Ratio -- Yes --> BinOut
    Ratio -- No --> TextOut
```

**Implementation Details:**
- **BOM check order matters:** UTF-32 LE starts with `FF FE 00 00`, which shares the exact 2-byte prefix `FF FE` of UTF-16 LE. Checking 4-byte BOMs before 2-byte BOMs guarantees unambiguous future encoding detection.
- **Allowed control bytes:** `\t` (0x09), `\n` (0x0A), `\r` (0x0D), Form Feed `0x0C`, and ANSI Escape `0x1B` are allowed so log files with terminal colors or formatted text aren't flagged as binary.
- **Integer ratio check:** Using `suspicious * 10 > window.len() * 3` avoids floating-point conversion while accurately enforcing a 30% threshold.

### 3.2 Single-Pass Line-Ending Detection (`detect_line_ending`)
Uses an explicit index loop (`while idx < sample.len()`) so that when `\r` is immediately followed by `\n`, it records `has_crlf = true` and advances `idx += 2` (preventing the `\n` from also tripping `has_lf = true`). Finally, a 3-boolean tuple `match (has_crlf, has_lf, has_cr)` maps cleanly to `None`, `Crlf`, `Lf`, `Cr`, or `Mixed`.

---

## 4. Planned Milestone Extensions
- **Milestone 1:** Path normalization utilities (cross-platform `/` relative keys and case-folding options).
- **Milestone 2:** Full character-set decoding via `encoding_rs` + `chardetng`.
