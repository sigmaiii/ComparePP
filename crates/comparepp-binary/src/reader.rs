use std::fs::File;
use std::io::{BufReader, Read, Seek, SeekFrom};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use comparepp_core::{CompareError, Result};
use serde::{Deserialize, Serialize};

use crate::{clamp_page_request, diff_window, BinaryPage, BinaryPageRequest, ByteRange};

/// Summary of binary differences across two files, produced by `scan_binary_diff_map`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BinaryDiffSummary {
    pub left_length: u64,
    pub right_length: u64,
    pub total_diff_bytes: u64,
    pub diff_ranges: Vec<ByteRange>,
    pub cancelled: bool,
}

/// Reads a window of bytes (`BinaryPage`) from both binary files starting at `req.offset` up to `req.length`.
pub fn read_binary_page(
    left_path: &Path,
    right_path: &Path,
    req: BinaryPageRequest,
) -> Result<BinaryPage> {
    let left_meta = std::fs::metadata(left_path).map_err(|source| CompareError::IoWithPath {
        path: left_path.to_path_buf(),
        source,
    })?;
    let right_meta = std::fs::metadata(right_path).map_err(|source| CompareError::IoWithPath {
        path: right_path.to_path_buf(),
        source,
    })?;
    let left_len = left_meta.len();
    let right_len = right_meta.len();

    if req.offset > left_len && req.offset > right_len && req.offset > 0 {
        return Err(CompareError::OutOfBounds {
            offset: req.offset,
            length: left_len.max(right_len),
        });
    }

    let mut left_bytes = Vec::new();
    if req.offset < left_len {
        let mut file = File::open(left_path).map_err(|source| CompareError::IoWithPath {
            path: left_path.to_path_buf(),
            source,
        })?;
        file.seek(SeekFrom::Start(req.offset)).map_err(|source| CompareError::IoWithPath {
            path: left_path.to_path_buf(),
            source,
        })?;
        let read_len = clamp_page_request(req, left_len)?;
        left_bytes.resize(read_len, 0);
        file.read_exact(&mut left_bytes).map_err(|source| CompareError::IoWithPath {
            path: left_path.to_path_buf(),
            source,
        })?;
    }

    let mut right_bytes = Vec::new();
    if req.offset < right_len {
        let mut file = File::open(right_path).map_err(|source| CompareError::IoWithPath {
            path: right_path.to_path_buf(),
            source,
        })?;
        file.seek(SeekFrom::Start(req.offset)).map_err(|source| CompareError::IoWithPath {
            path: right_path.to_path_buf(),
            source,
        })?;
        let read_len = clamp_page_request(req, right_len)?;
        right_bytes.resize(read_len, 0);
        file.read_exact(&mut right_bytes).map_err(|source| CompareError::IoWithPath {
            path: right_path.to_path_buf(),
            source,
        })?;
    }

    let diff_indices = diff_window(&left_bytes, &right_bytes);

    Ok(BinaryPage {
        offset: req.offset,
        left_bytes,
        right_bytes,
        diff_indices,
    })
}

/// Streams both files in 64 KB chunks, computing contiguous differing `ByteRange`s and total diff bytes.
pub fn scan_binary_diff_map(
    left_path: &Path,
    right_path: &Path,
    cancel: &AtomicBool,
) -> Result<BinaryDiffSummary> {
    let left_meta = std::fs::metadata(left_path).map_err(|source| CompareError::IoWithPath {
        path: left_path.to_path_buf(),
        source,
    })?;
    let right_meta = std::fs::metadata(right_path).map_err(|source| CompareError::IoWithPath {
        path: right_path.to_path_buf(),
        source,
    })?;
    let left_length = left_meta.len();
    let right_length = right_meta.len();

    let left_file = File::open(left_path).map_err(|source| CompareError::IoWithPath {
        path: left_path.to_path_buf(),
        source,
    })?;
    let right_file = File::open(right_path).map_err(|source| CompareError::IoWithPath {
        path: right_path.to_path_buf(),
        source,
    })?;

    let mut left_reader = BufReader::new(left_file);
    let mut right_reader = BufReader::new(right_file);

    let mut left_buf = vec![0u8; 65536];
    let mut right_buf = vec![0u8; 65536];
    let mut current_offset = 0u64;
    let mut total_diff_bytes = 0u64;
    let mut diff_ranges: Vec<ByteRange> = Vec::new();
    let mut current_range: Option<ByteRange> = None;

    loop {
        if cancel.load(Ordering::Relaxed) {
            return Ok(BinaryDiffSummary {
                left_length,
                right_length,
                total_diff_bytes,
                diff_ranges,
                cancelled: true,
            });
        }

        let n_left = left_reader.read(&mut left_buf).map_err(|source| CompareError::IoWithPath {
            path: left_path.to_path_buf(),
            source,
        })?;
        let n_right = right_reader.read(&mut right_buf).map_err(|source| CompareError::IoWithPath {
            path: right_path.to_path_buf(),
            source,
        })?;

        if n_left == 0 && n_right == 0 {
            break;
        }

        let max_n = n_left.max(n_right);
        for i in 0..max_n {
            let byte_offset = current_offset + i as u64;
            let l_byte = if i < n_left { Some(left_buf[i]) } else { None };
            let r_byte = if i < n_right { Some(right_buf[i]) } else { None };

            let is_diff = l_byte != r_byte;

            if is_diff {
                total_diff_bytes += 1;
                if let Some(ref mut r) = current_range {
                    if r.end == byte_offset {
                        r.end = byte_offset + 1;
                    } else {
                        diff_ranges.push(*r);
                        current_range = Some(ByteRange {
                            start: byte_offset,
                            end: byte_offset + 1,
                        });
                    }
                } else {
                    current_range = Some(ByteRange {
                        start: byte_offset,
                        end: byte_offset + 1,
                    });
                }
            } else {
                if let Some(r) = current_range.take() {
                    diff_ranges.push(r);
                }
            }
        }

        current_offset += max_n as u64;
    }

    if let Some(r) = current_range.take() {
        diff_ranges.push(r);
    }

    Ok(BinaryDiffSummary {
        left_length,
        right_length,
        total_diff_bytes,
        diff_ranges,
        cancelled: false,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn test_read_binary_page_basic() -> Result<()> {
        let dir = tempdir().unwrap();
        let left_path = dir.path().join("left.bin");
        let right_path = dir.path().join("right.bin");

        std::fs::write(&left_path, b"Hello World!")?;
        std::fs::write(&right_path, b"Hello WorlX!")?;

        let page = read_binary_page(
            &left_path,
            &right_path,
            BinaryPageRequest {
                offset: 6,
                length: 6,
            },
        )?;

        assert_eq!(page.offset, 6);
        assert_eq!(page.left_bytes, b"World!");
        assert_eq!(page.right_bytes, b"WorlX!");
        assert_eq!(page.diff_indices, vec![4]); // 'd' vs 'X' at index 4 of window

        Ok(())
    }

    #[test]
    fn test_read_binary_page_eof_clamping() -> Result<()> {
        let dir = tempdir().unwrap();
        let left_path = dir.path().join("left.bin");
        let right_path = dir.path().join("right.bin");

        std::fs::write(&left_path, b"Short")?;
        std::fs::write(&right_path, b"Much Longer File Content")?;

        let page = read_binary_page(
            &left_path,
            &right_path,
            BinaryPageRequest {
                offset: 2,
                length: 20,
            },
        )?;

        assert_eq!(page.left_bytes, b"ort");
        assert_eq!(page.right_bytes, b"ch Longer File Conte");

        // Request offset beyond left file length but within right file length
        let page2 = read_binary_page(
            &left_path,
            &right_path,
            BinaryPageRequest {
                offset: 5,
                length: 10,
            },
        )?;
        assert_eq!(page2.left_bytes, Vec::<u8>::new());
        assert_eq!(page2.right_bytes, b"Longer Fil");

        // Request offset beyond both files
        let oob = read_binary_page(
            &left_path,
            &right_path,
            BinaryPageRequest {
                offset: 100,
                length: 10,
            },
        );
        assert!(matches!(oob, Err(CompareError::OutOfBounds { .. })));

        Ok(())
    }

    #[test]
    fn test_scan_binary_diff_map_chunk_boundary() -> Result<()> {
        let dir = tempdir().unwrap();
        let left_path = dir.path().join("left.bin");
        let right_path = dir.path().join("right.bin");

        // Create large files > 65536 bytes to test 64 KB chunk boundaries and cross-boundary merging
        let mut left_data = vec![0u8; 70000];
        let mut right_data = vec![0u8; 70000];

        // Differing bytes at 65535 and 65536 (spanning across the 64KB chunk boundary)
        left_data[65535] = 1;
        left_data[65536] = 1;
        right_data[65535] = 2;
        right_data[65536] = 2;

        std::fs::write(&left_path, &left_data)?;
        std::fs::write(&right_path, &right_data)?;

        let cancel = AtomicBool::new(false);
        let summary = scan_binary_diff_map(&left_path, &right_path, &cancel)?;

        assert!(!summary.cancelled);
        assert_eq!(summary.left_length, 70000);
        assert_eq!(summary.right_length, 70000);
        assert_eq!(summary.total_diff_bytes, 2);
        // Should merge 65535 and 65536 into a single ByteRange [65535, 65537)
        assert_eq!(
            summary.diff_ranges,
            vec![ByteRange {
                start: 65535,
                end: 65537
            }]
        );

        Ok(())
    }

    #[test]
    fn test_scan_binary_diff_map_empty_vs_non_empty() -> Result<()> {
        let dir = tempdir().unwrap();
        let left_path = dir.path().join("left.bin");
        let right_path = dir.path().join("right.bin");

        std::fs::write(&left_path, b"")?;
        std::fs::write(&right_path, b"ABC")?;

        let cancel = AtomicBool::new(false);
        let summary = scan_binary_diff_map(&left_path, &right_path, &cancel)?;

        assert_eq!(summary.left_length, 0);
        assert_eq!(summary.right_length, 3);
        assert_eq!(summary.total_diff_bytes, 3);
        assert_eq!(
            summary.diff_ranges,
            vec![ByteRange { start: 0, end: 3 }]
        );

        Ok(())
    }

    #[test]
    fn test_scan_binary_diff_map_cancellation() -> Result<()> {
        let dir = tempdir().unwrap();
        let left_path = dir.path().join("left.bin");
        let right_path = dir.path().join("right.bin");

        std::fs::write(&left_path, vec![0u8; 100000])?;
        std::fs::write(&right_path, vec![1u8; 100000])?;

        let cancel = AtomicBool::new(true); // Pre-cancelled
        let summary = scan_binary_diff_map(&left_path, &right_path, &cancel)?;

        assert!(summary.cancelled);

        Ok(())
    }
}
