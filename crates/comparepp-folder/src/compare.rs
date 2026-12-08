use std::fs::File;
use std::io::{BufReader, Read};
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};

use comparepp_core::{CompareError, Result};
use crc32fast::Hasher as Crc32Hasher;

use crate::CompareRule;

const BUFFER_SIZE: usize = 64 * 1024;

/// Compare two files using the specified comparison rule.
/// Returns `Ok(true)` if files are identical, `Ok(false)` if different, or `Err` on I/O error / cancellation.
pub fn compare_files(
    left: &Path,
    right: &Path,
    rule: CompareRule,
    timestamp_tolerance_secs: u64,
    cancel: &AtomicBool,
    bytes_compared: &AtomicU64,
) -> Result<bool> {
    match rule {
        CompareRule::Metadata => compare_metadata(left, right, timestamp_tolerance_secs as i64),
        CompareRule::Crc32 => compare_crc32(left, right, cancel, bytes_compared),
        CompareRule::Blake3 => compare_blake3(left, right, cancel, bytes_compared),
        CompareRule::BinaryByteByByte => {
            compare_binary_byte_by_byte(left, right, cancel, bytes_compared)
        }
    }
}

fn compare_metadata(
    left: &Path,
    right: &Path,
    timestamp_tolerance_secs: i64,
) -> Result<bool> {
    let left_meta = std::fs::metadata(left)?;
    let right_meta = std::fs::metadata(right)?;

    if left_meta.len() != right_meta.len() {
        return Ok(false);
    }

    let left_mtime = left_meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64);
    let right_mtime = right_meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64);

    match (left_mtime, right_mtime) {
        (Some(l), Some(r)) => Ok((l - r).abs() <= timestamp_tolerance_secs),
        _ => Ok(false),
    }
}

fn compare_crc32(
    left: &Path,
    right: &Path,
    cancel: &AtomicBool,
    bytes_compared: &AtomicU64,
) -> Result<bool> {
    let left_size = std::fs::metadata(left)?.len();
    let right_size = std::fs::metadata(right)?.len();

    if left_size != right_size {
        return Ok(false);
    }

    let mut left_hasher = Crc32Hasher::new();
    let mut right_hasher = Crc32Hasher::new();

    let mut left_buf = vec![0u8; BUFFER_SIZE];
    let mut right_buf = vec![0u8; BUFFER_SIZE];

    let mut left_file = BufReader::new(File::open(left)?);
    let mut right_file = BufReader::new(File::open(right)?);

    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err(CompareError::Cancelled);
        }

        let left_read = left_file.read(&mut left_buf)?;
        let right_read = right_file.read(&mut right_buf)?;

        if left_read == 0 && right_read == 0 {
            break;
        }

        if left_read != right_read {
            return Ok(false);
        }

        bytes_compared.fetch_add(left_read as u64, Ordering::Relaxed);
        left_hasher.update(&left_buf[..left_read]);
        right_hasher.update(&right_buf[..right_read]);
    }

    Ok(left_hasher.finalize() == right_hasher.finalize())
}

fn compare_blake3(
    left: &Path,
    right: &Path,
    cancel: &AtomicBool,
    bytes_compared: &AtomicU64,
) -> Result<bool> {
    let left_size = std::fs::metadata(left)?.len();
    let right_size = std::fs::metadata(right)?.len();

    if left_size != right_size {
        return Ok(false);
    }

    let mut left_hasher = blake3::Hasher::new();
    let mut right_hasher = blake3::Hasher::new();

    let mut left_buf = vec![0u8; BUFFER_SIZE];
    let mut right_buf = vec![0u8; BUFFER_SIZE];

    let mut left_file = BufReader::new(File::open(left)?);
    let mut right_file = BufReader::new(File::open(right)?);

    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err(CompareError::Cancelled);
        }

        let left_read = left_file.read(&mut left_buf)?;
        let right_read = right_file.read(&mut right_buf)?;

        if left_read == 0 && right_read == 0 {
            break;
        }

        if left_read != right_read {
            return Ok(false);
        }

        bytes_compared.fetch_add(left_read as u64, Ordering::Relaxed);
        left_hasher.update(&left_buf[..left_read]);
        right_hasher.update(&right_buf[..right_read]);
    }

    Ok(left_hasher.finalize() == right_hasher.finalize())
}

fn compare_binary_byte_by_byte(
    left: &Path,
    right: &Path,
    cancel: &AtomicBool,
    bytes_compared: &AtomicU64,
) -> Result<bool> {
    let left_size = std::fs::metadata(left)?.len();
    let right_size = std::fs::metadata(right)?.len();

    if left_size != right_size {
        return Ok(false);
    }

    let mut left_buf = vec![0u8; BUFFER_SIZE];
    let mut right_buf = vec![0u8; BUFFER_SIZE];

    let mut left_file = BufReader::new(File::open(left)?);
    let mut right_file = BufReader::new(File::open(right)?);

    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err(CompareError::Cancelled);
        }

        let left_read = left_file.read(&mut left_buf)?;
        let right_read = right_file.read(&mut right_buf)?;

        if left_read == 0 && right_read == 0 {
            break;
        }

        if left_read != right_read {
            return Ok(false);
        }

        bytes_compared.fetch_add(left_read as u64, Ordering::Relaxed);
        if left_buf[..left_read] != right_buf[..right_read] {
            return Ok(false);
        }
    }

    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn compare_metadata_identical_files() {
        let dir = tempdir().unwrap();
        let left = dir.path().join("left.txt");
        let right = dir.path().join("right.txt");
        fs::write(&left, b"hello").unwrap();
        fs::write(&right, b"hello").unwrap();
        std::thread::sleep(std::time::Duration::from_millis(10));
        let cancel = AtomicBool::new(false);
        let bytes = AtomicU64::new(0);
        assert!(compare_files(&left, &right, CompareRule::Metadata, 2, &cancel, &bytes).unwrap());
    }

    #[test]
    fn compare_metadata_different_size() {
        let dir = tempdir().unwrap();
        let left = dir.path().join("left.txt");
        let right = dir.path().join("right.txt");
        fs::write(&left, b"hello").unwrap();
        fs::write(&right, b"hello world").unwrap();
        let cancel = AtomicBool::new(false);
        let bytes = AtomicU64::new(0);
        assert!(!compare_files(&left, &right, CompareRule::Metadata, 2, &cancel, &bytes).unwrap());
    }

    #[test]
    fn compare_crc32_identical_files() {
        let dir = tempdir().unwrap();
        let left = dir.path().join("left.bin");
        let right = dir.path().join("right.bin");
        fs::write(&left, b"hello world").unwrap();
        fs::write(&right, b"hello world").unwrap();
        let cancel = AtomicBool::new(false);
        let bytes = AtomicU64::new(0);
        assert!(compare_files(&left, &right, CompareRule::Crc32, 2, &cancel, &bytes).unwrap());
    }

    #[test]
    fn compare_crc32_different_content() {
        let dir = tempdir().unwrap();
        let left = dir.path().join("left.bin");
        let right = dir.path().join("right.bin");
        fs::write(&left, b"hello").unwrap();
        fs::write(&right, b"world").unwrap();
        let cancel = AtomicBool::new(false);
        let bytes = AtomicU64::new(0);
        assert!(!compare_files(&left, &right, CompareRule::Crc32, 2, &cancel, &bytes).unwrap());
    }

    #[test]
    fn compare_blake3_identical_files() {
        let dir = tempdir().unwrap();
        let left = dir.path().join("left.bin");
        let right = dir.path().join("right.bin");
        fs::write(&left, b"hello world").unwrap();
        fs::write(&right, b"hello world").unwrap();
        let cancel = AtomicBool::new(false);
        let bytes = AtomicU64::new(0);
        assert!(compare_files(&left, &right, CompareRule::Blake3, 2, &cancel, &bytes).unwrap());
    }

    #[test]
    fn compare_blake3_different_content() {
        let dir = tempdir().unwrap();
        let left = dir.path().join("left.bin");
        let right = dir.path().join("right.bin");
        fs::write(&left, b"hello").unwrap();
        fs::write(&right, b"world").unwrap();
        let cancel = AtomicBool::new(false);
        let bytes = AtomicU64::new(0);
        assert!(!compare_files(&left, &right, CompareRule::Blake3, 2, &cancel, &bytes).unwrap());
    }

    #[test]
    fn compare_binary_byte_by_byte_identical_files() {
        let dir = tempdir().unwrap();
        let left = dir.path().join("left.bin");
        let right = dir.path().join("right.bin");
        fs::write(&left, b"hello world").unwrap();
        fs::write(&right, b"hello world").unwrap();
        let cancel = AtomicBool::new(false);
        let bytes = AtomicU64::new(0);
        assert!(
            compare_files(&left, &right, CompareRule::BinaryByteByByte, 2, &cancel, &bytes)
                .unwrap()
        );
    }

    #[test]
    fn compare_binary_byte_by_byte_different_content() {
        let dir = tempdir().unwrap();
        let left = dir.path().join("left.bin");
        let right = dir.path().join("right.bin");
        fs::write(&left, b"hello").unwrap();
        fs::write(&right, b"world").unwrap();
        let cancel = AtomicBool::new(false);
        let bytes = AtomicU64::new(0);
        assert!(
            !compare_files(&left, &right, CompareRule::BinaryByteByByte, 2, &cancel, &bytes)
                .unwrap()
        );
    }

    #[test]
    fn compare_binary_byte_by_byte_short_circuits_on_size_mismatch() {
        let dir = tempdir().unwrap();
        let left = dir.path().join("left.bin");
        let right = dir.path().join("right.bin");
        fs::write(&left, b"short").unwrap();
        fs::write(&right, b"this is much longer content").unwrap();
        let cancel = AtomicBool::new(false);
        let bytes = AtomicU64::new(0);
        assert!(
            !compare_files(&left, &right, CompareRule::BinaryByteByByte, 2, &cancel, &bytes)
                .unwrap()
        );
    }

    #[test]
    fn cancellation_returns_error() {
        let dir = tempdir().unwrap();
        let left = dir.path().join("left.bin");
        let right = dir.path().join("right.bin");
        fs::write(&left, vec![0u8; 100_000]).unwrap();
        fs::write(&right, vec![0u8; 100_000]).unwrap();
        let cancel = AtomicBool::new(true);
        let bytes = AtomicU64::new(0);
        let err = compare_files(&left, &right, CompareRule::Crc32, 2, &cancel, &bytes).unwrap_err();
        assert!(matches!(err, CompareError::Cancelled));
    }
}