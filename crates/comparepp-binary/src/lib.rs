//! `comparepp-binary` powers the side-by-side Hex / Binary compare view (Milestone 3).
//!
//! To handle multi-gigabyte binary files without exhausting WebView memory,
//! this crate is designed around windowed/paged reads (`BinaryPageRequest` -> `BinaryPage`)
//! and compact diff-range maps (`Vec<ByteRange>`).
//!
//! Milestone 0 includes the core DTOs plus a working, zero-allocation `inspect_bytes`
//! decoder demonstrating Rust byte slices (`&[u8]`), endianness, and `Option<T>`.

pub mod patch;
pub mod reader;
pub mod resync;

pub use patch::copy_byte_range;
pub use reader::{read_binary_page, scan_binary_diff_map, BinaryDiffSummary};
pub use resync::{resync_binary_diff, ResyncDiffOp};

use comparepp_core::{CompareError, Result};
use serde::{Deserialize, Serialize};

/// Half-open byte offset interval `[start, end)` representing a contiguous differing block.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ByteRange {
    pub start: u64,
    pub end: u64,
}

/// Request sent by the virtualized Hex UI to load a visible window of bytes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BinaryPageRequest {
    pub offset: u64,
    pub length: usize,
}

/// Response returned to the Hex UI for a single visible byte window.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BinaryPage {
    pub offset: u64,
    pub left_bytes: Vec<u8>,
    pub right_bytes: Vec<u8>,
    /// Indices relative to `offset` where `left_bytes[i] != right_bytes[i]` or one side ended.
    pub diff_indices: Vec<usize>,
}

/// Byte order used by the Hex Inspector sidebar.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Endianness {
    Little,
    Big,
}

/// Multi-type interpretation of up to 8 bytes starting at the cursor offset.
///
/// Fields are `Option<T>` because fewer than 2, 4, or 8 bytes may remain near EOF.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ByteInspection {
    pub u8_val: Option<u8>,
    pub i8_val: Option<i8>,
    pub u16_val: Option<u16>,
    pub i16_val: Option<i16>,
    pub u32_val: Option<u32>,
    pub i32_val: Option<i32>,
    pub u64_val: Option<u64>,
    pub i64_val: Option<i64>,
    pub f32_val: Option<f32>,
    pub f64_val: Option<f64>,
}

/// Decodes up to 8 bytes at the start of `bytes` into integer and floating-point values.
///
/// Demonstrates safe fixed-size array conversion (`TryInto`) in Rust: no unsafe pointer
/// casting or out-of-bounds reads are possible.
pub fn inspect_bytes(bytes: &[u8], endianness: Endianness) -> ByteInspection {
    let b1 = bytes.first().copied();
    let b2: Option<[u8; 2]> = bytes.get(0..2).and_then(|s| s.try_into().ok());
    let b4: Option<[u8; 4]> = bytes.get(0..4).and_then(|s| s.try_into().ok());
    let b8: Option<[u8; 8]> = bytes.get(0..8).and_then(|s| s.try_into().ok());

    match endianness {
        Endianness::Little => ByteInspection {
            u8_val: b1,
            i8_val: b1.map(|v| v as i8),
            u16_val: b2.map(u16::from_le_bytes),
            i16_val: b2.map(i16::from_le_bytes),
            u32_val: b4.map(u32::from_le_bytes),
            i32_val: b4.map(i32::from_le_bytes),
            u64_val: b8.map(u64::from_le_bytes),
            i64_val: b8.map(i64::from_le_bytes),
            f32_val: b4.map(f32::from_le_bytes),
            f64_val: b8.map(f64::from_le_bytes),
        },
        Endianness::Big => ByteInspection {
            u8_val: b1,
            i8_val: b1.map(|v| v as i8),
            u16_val: b2.map(u16::from_be_bytes),
            i16_val: b2.map(i16::from_be_bytes),
            u32_val: b4.map(u32::from_be_bytes),
            i32_val: b4.map(i32::from_be_bytes),
            u64_val: b8.map(u64::from_be_bytes),
            i64_val: b8.map(i64::from_be_bytes),
            f32_val: b4.map(f32::from_be_bytes),
            f64_val: b8.map(f64::from_be_bytes),
        },
    }
}

/// Computes differing indices within a single byte window `[0..max(left.len(), right.len()))`.
pub fn diff_window(left: &[u8], right: &[u8]) -> Vec<usize> {
    let max_len = left.len().max(right.len());
    (0..max_len)
        .filter(|&i| left.get(i) != right.get(i))
        .collect()
}

/// Validates a paged read request against a file's byte length and returns the clamped read size.
pub fn clamp_page_request(req: BinaryPageRequest, file_length: u64) -> Result<usize> {
    if req.offset > file_length {
        return Err(CompareError::OutOfBounds {
            offset: req.offset,
            length: file_length,
        });
    }
    let remaining = (file_length - req.offset).min(usize::MAX as u64) as usize;
    Ok(req.length.min(remaining))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inspect_bytes_respects_endianness_and_short_buffers() {
        let sample = [0x01, 0x02, 0x03, 0x04];
        let le = inspect_bytes(&sample, Endianness::Little);
        let be = inspect_bytes(&sample, Endianness::Big);

        assert_eq!(le.u16_val, Some(0x0201));
        assert_eq!(be.u16_val, Some(0x0102));
        assert_eq!(le.u32_val, Some(0x0403_0201));
        assert_eq!(be.u32_val, Some(0x0102_0304));
        // Only 4 bytes supplied, so 8-byte fields safely yield None instead of panicking.
        assert_eq!(le.u64_val, None);
        assert_eq!(be.f64_val, None);
    }

    #[test]
    fn diff_window_handles_mismatched_lengths() {
        assert_eq!(diff_window(b"ABCD", b"AXCD"), vec![1]);
        assert_eq!(diff_window(b"AB", b"ABCD"), vec![2, 3]);
        assert_eq!(diff_window(b"SAME", b"SAME"), Vec::<usize>::new());
    }

    #[test]
    fn clamp_page_request_bounds_checks_offsets() {
        let req = BinaryPageRequest {
            offset: 90,
            length: 64,
        };
        assert_eq!(clamp_page_request(req, 100).unwrap(), 10);

        let oob = BinaryPageRequest {
            offset: 101,
            length: 16,
        };
        assert!(matches!(
            clamp_page_request(oob, 100),
            Err(CompareError::OutOfBounds {
                offset: 101,
                length: 100
            })
        ));
    }
}
