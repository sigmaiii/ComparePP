# Module: `comparepp-binary` (Milestone 3 Core Binary & Hex Engine)

- **Path:** `crates/comparepp-binary/`
- **Crate Type:** Pure Rust library (`rlib`)
- **Dependencies:** `comparepp-core`, `serde`, `tempfile`

---

## 1. Module Structure

```text
crates/comparepp-binary/
├── Cargo.toml
└── src/
    ├── lib.rs        # Paged binary DTOs, multi-type endian byte inspector, window differ, page clamping
    ├── reader.rs     # Windowed file reader (`read_binary_page`) & streaming 64KB diff scanner (`scan_binary_diff_map`)
    └── patch.rs      # Atomic byte range patcher (`copy_byte_range`) via sibling temp file replacement
```

---

## 2. Main Submodules, DTOs & Functions

### 2.1 `lib.rs` — DTOs, Endianness & Byte Inspector
- **`ByteRange`**: `start: u64`, `end: u64` (half-open interval `[start, end)`).
- **`BinaryPageRequest`**: `offset: u64`, `length: usize`.
- **`BinaryPage`**: `offset: u64`, `left_bytes: Vec<u8>`, `right_bytes: Vec<u8>`, `diff_indices: Vec<usize>`.
- **`Endianness`**: `Little`, `Big`.
- **`ByteInspection`**: `u8_val`, `i8_val`, `u16_val`, `i16_val`, `u32_val`, `i32_val`, `u64_val`, `i64_val`, `f32_val`, `f64_val` (`Option<T>` fields safely handling short buffers near EOF).
- **`inspect_bytes(bytes: &[u8], endianness: Endianness) -> ByteInspection`**: Decodes up to 8 bytes into integers and floats safely using `TryInto`.
- **`diff_window(left: &[u8], right: &[u8]) -> Vec<usize>`**: Computes differing indices within a byte window.
- **`clamp_page_request(req: BinaryPageRequest, file_length: u64) -> Result<usize>`**: Bounds checks and clamps page requests against file length.

### 2.2 `reader.rs` — Paged Reader & Streaming 64 KB Diff Scanner
- **`BinaryDiffSummary`**: `left_length: u64`, `right_length: u64`, `total_diff_bytes: u64`, `diff_ranges: Vec<ByteRange>`, `cancelled: bool`.
- **`read_binary_page(left_path: &Path, right_path: &Path, req: BinaryPageRequest) -> Result<BinaryPage>`**: Seeks and reads windowed byte slices from both files.
- **`scan_binary_diff_map(left_path: &Path, right_path: &Path, cancel: &AtomicBool) -> Result<BinaryDiffSummary>`**: Streams files in 64 KB (`65536` byte) buffers, identifies differing bytes, merges adjacent/chunk-boundary ranges, and respects cooperative cancellation tokens.

### 2.3 `patch.rs` — Atomic Byte-Range Patcher
- **`copy_byte_range(src_path: &Path, dst_path: &Path, range: ByteRange) -> Result<()>`**: Reads a byte range from `src_path`, updates `dst_path`, writes to a sibling temporary file via `tempfile::NamedTempFile`, and atomically persists/renames over `dst_path`.

---

## 3. Unit Test Coverage (10 Tests)
`comparepp-binary` includes 10 robust unit tests across its modules:
1. `inspect_bytes_respects_endianness_and_short_buffers`
2. `diff_window_handles_mismatched_lengths`
3. `clamp_page_request_bounds_checks_offsets`
4. `test_read_binary_page_basic`
5. `test_read_binary_page_eof_clamping`
6. `test_scan_binary_diff_map_chunk_boundary`
7. `test_scan_binary_diff_map_empty_vs_non_empty`
8. `test_scan_binary_diff_map_cancellation`
9. `test_copy_byte_range_patching`
10. `test_copy_byte_range_extending_destination`
