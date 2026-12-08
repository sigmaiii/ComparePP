# Milestone 3 — Side-by-Side Hex / Binary Compare & Desktop Integration

> **Scope:** Milestone 3 Side-by-Side Hex / Binary Compare (`comparepp-binary` paged reader `read_binary_page`, streaming 64 KB `scan_binary_diff_map` with chunk-boundary merging & `AtomicBool` cancellation, atomic `copy_byte_range` patcher, `comparepp diff --binary` CLI, Tauri binary diff IPC commands, and React `HexCompareView` + `FolderCompareView` Hex button).

---

## 1. Overall System Architecture (Milestone 3)

ComparePP Milestone 3 builds upon Milestone 2 by fully activating the **Binary & Hex Engine (`comparepp-binary`)**, binary diff scanning, terminal `comparepp diff --binary` CLI subcommand, Tauri binary diff IPC commands, and the interactive React side-by-side `HexCompareView`.

Strict engine-UI decoupling remains core:
- `comparepp-binary` operates as a pure-Rust library with zero UI or async runtime dependencies.
- `src-tauri` exposes binary scanning, page reading, byte inspection, and range patching safely over Tauri IPC.
- `comparepp-cli` invokes the exact same engine functions for terminal automation and CI pipelines.

```mermaid
flowchart TB
    subgraph UI["ui/ (React 19 + TypeScript + Vite + Tailwind v4)"]
        App["App.tsx<br/>Multi-Tab Workspace Shell"]
        FolderView["views/FolderCompare/FolderCompareView.tsx<br/>Folder Compare & Hex Button Navigation"]
        HexView["views/HexCompare/HexCompareView.tsx<br/>Side-by-Side Hex Grid & Byte Inspector"]
        Api["api/tauri.ts<br/>Typed IPC Client + Browser Mocks"]
        App --> FolderView
        App --> HexView
        FolderView -->|"Click Hex Compare"| Api
        HexView --> Api
        Api -->|"invoke"| Tauri
    end

    subgraph Tauri["src-tauri/ (Tauri v2 Desktop Shell)"]
        Main["main.rs -> lib.rs<br/>App Builder & Command Registry"]
        State["state.rs<br/>AppState (AtomicU64 + binary_scan_cancel)"]
        Cmds["commands/binary_diff.rs<br/>scan_binary_diff_cmd, cancel_binary_scan, read_binary_page_cmd, copy_binary_range_cmd"]
        Main --> State
        Main --> Cmds
        Cmds --> State
    end

    subgraph Workspace["crates/ (Pure Rust Engine Crates)"]
        Core["comparepp-core<br/>Errors, DTOs"]
        Binary["comparepp-binary<br/>reader.rs, patch.rs, lib.rs"]
        Cli["comparepp-cli<br/>comparepp diff --binary"]

        Binary --> Core
        Cli --> Core
        Cli --> Binary
    end

    Cmds --> Binary
```

### Milestone 3 Sequence Diagram: End-to-End Hex Compare, Inspect & Patch Flow

```mermaid
sequenceDiagram
    participant User
    participant React as HexCompareView.tsx
    participant Client as api/tauri.ts
    participant Tauri as src-tauri/commands/binary_diff.rs
    participant Engine as comparepp-binary (reader/patch)

    User->>React: Opens binary file pair or clicks Hex button from FolderCompareView
    React->>Client: scanBinaryDiff(leftPath, rightPath)
    Client->>Tauri: invoke("scan_binary_diff_cmd", { leftPath, rightPath })
    Tauri->>Engine: scan_binary_diff_map(left_path, right_path, &cancel_token)
    Engine-->>Tauri: BinaryDiffSummary (Diff Ranges, Total Diff Bytes)
    Tauri-->>Client: JSON BinaryDiffSummary
    Client-->>React: Typed BinaryDiffSummary
    React->>Client: readBinaryPage(leftPath, rightPath, offset, length)
    Client->>Tauri: invoke("read_binary_page_cmd", { leftPath, rightPath, offset, length })
    Tauri->>Engine: read_binary_page(left_path, right_path, req)
    Engine-->>Tauri: BinaryPage (Left/Right bytes, Diff indices)
    Tauri-->>Client: BinaryPage DTO
    Client-->>React: Typed BinaryPage
    React-->>User: Renders Synchronized Hex/ASCII Grid with Highlighted Diffs
    
    User->>React: Clicks byte in Hex table
    React->>Client: inspectSampleBytes(slice, endianness)
    Client->>Tauri: invoke("inspect_sample_bytes", ...)
    Tauri-->>React: ByteInspection (u8, i16, u32, f64, etc.)
    
    User->>React: Clicks "Copy Range" (Patch Left ↔ Right)
    React->>Client: copyBinaryRange(srcPath, dstPath, range)
    Client->>Tauri: invoke("copy_binary_range_cmd", { srcPath, dstPath, range })
    Tauri->>Engine: copy_byte_range(src_path, dst_path, range)
    Engine-->>Tauri: Ok(()) (writes sibling temp file & atomically persists)
    Tauri-->>Client: Success
    React->>Client: scanBinaryDiff & reload page
    React-->>User: Updated Hex Diff View
```

---

## 2. Module Index

| Module | Path | Language / Role | Deep-Dive Documentation |
| :--- | :--- | :--- | :--- |
| **Core Engine** | `crates/comparepp-core` | Rust library — shared types, errors, binary/text sniffing | [comparepp-core.md](./modules/comparepp-core.md) |
| **Folder Engine** | `crates/comparepp-folder` | Rust library — scanner, compare rules, sync planner & execution | [comparepp-folder.md](./modules/comparepp-folder.md) |
| **Text Diff Engine** | `crates/comparepp-diff` | Rust library — 2-way Myers diff, encoding decoding, inline spans | [comparepp-diff.md](./modules/comparepp-diff.md) |
| **Binary / Hex Engine** | `crates/comparepp-binary` | Rust library — paged binary reader, streaming 64KB diff scanner, atomic patcher | [comparepp-binary.md](./modules/comparepp-binary.md) |
| **CLI Binary** | `crates/comparepp-cli` | Rust binary — terminal `folder`, `diff`, and `diff --binary` subcommands | [comparepp-cli.md](./modules/comparepp-cli.md) |
| **Desktop Shell** | `src-tauri` | Rust + Tauri v2 — folder, text & binary IPC commands + cancellation tokens | [src-tauri.md](./modules/src-tauri.md) |
| **Frontend UI** | `ui` | TypeScript + React + Vite — `FolderCompareView`, `HexCompareView`, byte inspector | [ui.md](./modules/ui.md) |

---

## 3. Rust Learning Companion (Concepts Introduced in Milestone 3)

1. **Buffered Windowed File Seeking (`std::io::Seek` & `Read`):**
   In `crates/comparepp-binary/src/reader.rs`, `read_binary_page` utilizes `File::open`, `Seek::seek(SeekFrom::Start(offset))`, and `Read::read_exact` to read arbitrary 256-byte windows from multi-gigabyte binary files without loading the entire file into memory.
2. **Streaming 64 KB Chunk-Boundary Diff Scanning (`BufReader` & `ByteRange` merging):**
   `scan_binary_diff_map` processes files in 64 KB (`65536` byte) buffers. When differing bytes span across 64 KB chunk boundaries, the scanner checks `r.end == byte_offset` and seamlessly merges adjacent differing offsets into a contiguous `ByteRange [start, end)`.
3. **Cooperative Cancellation via `Arc<AtomicBool>`:**
   Long-running binary diff scans accept an `&AtomicBool` cancellation token (`binary_scan_cancel` in `AppState`), checking `cancel.load(Ordering::Relaxed)` on each chunk iteration to abort immediately upon user request.
4. **Atomic Byte-Range Patcher (`tempfile::NamedTempFile` & `persist`):**
   `copy_byte_range` in `crates/comparepp-binary/src/patch.rs` reads bytes from the source file, updates the target byte range in memory, writes to a sibling temporary file in the destination's parent directory (`NamedTempFile::new_in`), and atomically replaces the destination file via `persist` (with fallback to `remove_file` + `rename`).
5. **Safe Endianness & Type Decoding (`TryInto` & `from_le_bytes` / `from_be_bytes`):**
   `inspect_bytes` uses safe slice slicing and `TryInto` conversions to decode 1, 2, 4, or 8 bytes into integers (`u8`, `i16`, `u32`, `i64`) and floats (`f32`, `f64`) under either Little or Big Endianness without risking unsafe pointer casts or out-of-bounds panics.
