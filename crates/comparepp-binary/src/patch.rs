use std::fs::File;
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::Path;

use comparepp_core::{CompareError, Result};

use crate::ByteRange;

/// Copies a byte range `[range.start, range.end)` from `src_path` into `dst_path` at `range.start`,
/// writing via a sibling temporary file in `dst_path`'s parent directory and atomically replacing `dst_path`.
pub fn copy_byte_range(src_path: &Path, dst_path: &Path, range: ByteRange) -> Result<()> {
    if range.start >= range.end {
        return Ok(());
    }

    let src_meta = std::fs::metadata(src_path).map_err(|source| CompareError::IoWithPath {
        path: src_path.to_path_buf(),
        source,
    })?;
    let src_len = src_meta.len();

    if range.start >= src_len {
        return Ok(());
    }

    let read_len = ((range.end - range.start).min(src_len - range.start)) as usize;

    let mut src_file = File::open(src_path).map_err(|source| CompareError::IoWithPath {
        path: src_path.to_path_buf(),
        source,
    })?;
    src_file.seek(SeekFrom::Start(range.start)).map_err(|source| CompareError::IoWithPath {
        path: src_path.to_path_buf(),
        source,
    })?;

    let mut src_bytes = vec![0u8; read_len];
    src_file.read_exact(&mut src_bytes).map_err(|source| CompareError::IoWithPath {
        path: src_path.to_path_buf(),
        source,
    })?;

    let mut dst_bytes = if dst_path.exists() {
        std::fs::read(dst_path).map_err(|source| CompareError::IoWithPath {
            path: dst_path.to_path_buf(),
            source,
        })?
    } else {
        Vec::new()
    };

    let target_end = range.start + read_len as u64;
    if dst_bytes.len() < target_end as usize {
        dst_bytes.resize(target_end as usize, 0);
    }

    dst_bytes[range.start as usize..target_end as usize].copy_from_slice(&src_bytes);

    let parent = dst_path.parent().unwrap_or_else(|| Path::new("."));
    if !parent.as_os_str().is_empty() {
        std::fs::create_dir_all(parent).map_err(|source| CompareError::IoWithPath {
            path: parent.to_path_buf(),
            source,
        })?;
    }

    let mut tmp_file = tempfile::NamedTempFile::new_in(parent).map_err(|source| CompareError::IoWithPath {
        path: parent.to_path_buf(),
        source,
    })?;
    let tmp_path = tmp_file.path().to_path_buf();

    tmp_file.write_all(&dst_bytes).map_err(|source| CompareError::IoWithPath {
        path: tmp_path.clone(),
        source,
    })?;
    tmp_file.flush().map_err(|source| CompareError::IoWithPath {
        path: tmp_path.clone(),
        source,
    })?;

    if let Err(e) = tmp_file.persist(dst_path) {
        let temp_path_ref = e.file.path().to_path_buf();
        if dst_path.exists() {
            std::fs::remove_file(dst_path).map_err(|source| CompareError::IoWithPath {
                path: dst_path.to_path_buf(),
                source,
            })?;
        }
        std::fs::rename(&temp_path_ref, dst_path).map_err(|source| CompareError::IoWithPath {
            path: dst_path.to_path_buf(),
            source,
        })?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn test_copy_byte_range_patching() -> Result<()> {
        let dir = tempdir().unwrap();
        let src_path = dir.path().join("source.bin");
        let dst_path = dir.path().join("dest.bin");

        std::fs::write(&src_path, b"ABCDE12345")?;
        std::fs::write(&dst_path, b"ABCDE99999")?;

        // Copy range [5, 10) from src ("12345") to dst at offset 5
        copy_byte_range(
            &src_path,
            &dst_path,
            ByteRange { start: 5, end: 10 },
        )?;

        let updated = std::fs::read(&dst_path)?;
        assert_eq!(updated, b"ABCDE12345");

        Ok(())
    }

    #[test]
    fn test_copy_byte_range_extending_destination() -> Result<()> {
        let dir = tempdir().unwrap();
        let src_path = dir.path().join("source.bin");
        let dst_path = dir.path().join("dest.bin");

        std::fs::write(&src_path, b"Hello World")?;
        std::fs::write(&dst_path, b"Hello")?; // shorter destination

        // Copy range [5, 11) (" World") extending dst
        copy_byte_range(
            &src_path,
            &dst_path,
            ByteRange { start: 5, end: 11 },
        )?;

        let updated = std::fs::read(&dst_path)?;
        assert_eq!(updated, b"Hello World");

        Ok(())
    }
}
