# Module: `comparepp-binary`

- **Path:** `crates/comparepp-binary/`
- **Crate Type:** Pure Rust library (`rlib`)
- **Dependencies:** `comparepp-core`, `serde`

---

## 1. Module Structure

```text
crates/comparepp-binary/
├── Cargo.toml
└── src/
    └── lib.rs      # Paged binary DTOs, multi-type endian byte inspector, and window differ
```

In Milestone 3, `src/` will expand into:
- `reader.rs` — `Seek` + buffered windowed file reader (and optional `memmap2` fast path).
- `scanner.rs` — background streaming scanner building compact `Vec<ByteRange>` diff maps for multi-GB binaries.
- `patch.rs` — atomic copy/write of byte ranges Left ↔ Right.

---

## 2. Main Flows

### 2.1 Windowed / Paged Reading Architecture (Why Not Load Full Files?)
A naive desktop diff tool that reads a 2 GB `.iso` or `.bin` file into RAM and serializes it as JSON to the WebView would immediately crash with Out-Of-Memory.
Instead, `comparepp-binary` enforces a **paged contract**:
1. The virtualized React Hex Grid computes the currently scrolled byte range (e.g., `offset = 0x0010_0000`, `length = 4096`).
2. It sends a `BinaryPageRequest { offset, length }` over Tauri IPC.
3. Rust seeks both open file handles to `offset`, reads at most `length` bytes, runs `diff_window(&left, &right)` to compute `diff_indices`, and returns a tiny `BinaryPage` payload (<16 KB).
4. Separately, a background scan produces a compact list of `ByteRange { start, end }` intervals so the scrollbar minimap and *Next/Prev Diff* buttons jump instantly across gigabyte files.

---

## 3. Algorithms Worth Describing

### 3.1 Safe Multi-Type Endian Byte Inspector (`inspect_bytes`)
When inspecting binary headers or structs in a Hex viewer, users click any offset and need to see what those bytes represent as `u8`, `i8`, `u16`, `i16`, `u32`, `i32`, `u64`, `i64`, `f32`, and `f64` in either **Little Endian** or **Big Endian**.

In C/C++, casting raw byte pointers risks alignment UB or reading past EOF. In Rust, `inspect_bytes(bytes: &[u8], endianness: Endianness)` achieves complete memory safety with zero `unsafe` blocks:
1. Slices exact sub-ranges using bounds-checked `bytes.get(0..N)` (returns `Option<&[u8]>`).
2. Converts each slice into a fixed-size byte array `[u8; N]` via `.and_then(|s| s.try_into().ok())`.
3. Maps standard-library endianness constructors (`u32::from_le_bytes`, `f64::from_be_bytes`, etc.) over each `Option<[u8; N]>`.
4. Near EOF (e.g., only 4 bytes remain), 8-byte fields (`u64_val`, `i64_val`, `f64_val`) automatically evaluate to `None` rather than panicking or reading garbage memory.

### 3.2 Length-Safe Window Differ (`diff_window`)
Compares `left: &[u8]` and `right: &[u8]` over `0..left.len().max(right.len())` using `left.get(i) != right.get(i)`. Because `Option<&u8>` implements `PartialEq`, trailing bytes when one file is longer than the other (`Some(&b) != None`) are automatically flagged as differences without extra boundary branches.
