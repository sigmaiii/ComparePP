//! Fast, allocation-free content and line-ending detection.
//!
//! Both functions take a byte slice (`&[u8]`) rather than owning a `Vec<u8>`.
//! Accepting `&[u8]` is a fundamental Rust idiom: callers can pass a stack array,
//! a slice of a memory-mapped file, or a sub-slice of a `Vec<u8>` without copying data.

use crate::types::{ContentKind, LineEnding};

/// Maximum number of leading bytes inspected when sniffing whether a file is text or binary.
pub const DEFAULT_SNIFF_LIMIT: usize = 8192;

/// Classifies a byte sample as `ContentKind::Text` or `ContentKind::Binary`.
///
/// # Algorithm
/// 1. Empty slices are treated as `Text`.
/// 2. Recognizes UTF-8, UTF-16 LE/BE, and UTF-32 LE/BE Byte Order Marks (BOMs) first,
///    preventing UTF-16/UTF-32 text files (which legitimately contain `0x00` bytes)
///    from being misclassified as binary.
/// 3. Inspects up to `DEFAULT_SNIFF_LIMIT` bytes:
///    - Any NUL byte (`0x00`) immediately marks the payload as `Binary` (matching Git's heuristic).
///    - Counts unexpected ASCII control bytes (excluding `\t`, `\n`, `\r`, `\x0C`, `\x1B`).
///    - If more than 30% of inspected bytes are suspicious control bytes, classifies as `Binary`.
pub fn detect_content_kind(sample: &[u8]) -> ContentKind {
    if sample.is_empty() {
        return ContentKind::Text;
    }

    // Check UTF-32 BOMs before UTF-16 BOMs because UTF-32 LE starts with UTF-16 LE (`FF FE`).
    if sample.starts_with(&[0x00, 0x00, 0xFE, 0xFF])
        || sample.starts_with(&[0xFF, 0xFE, 0x00, 0x00])
        || sample.starts_with(&[0xFF, 0xFE])
        || sample.starts_with(&[0xFE, 0xFF])
    {
        return ContentKind::Text;
    }

    // Strip optional UTF-8 BOM if present, then inspect up to DEFAULT_SNIFF_LIMIT bytes.
    let body = sample.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(sample);
    let window = &body[..body.len().min(DEFAULT_SNIFF_LIMIT)];

    let mut suspicious_control_bytes = 0usize;

    for &byte in window {
        if byte == 0x00 {
            return ContentKind::Binary;
        }
        let is_allowed_control = matches!(byte, b'\t' | b'\n' | b'\r' | 0x0C | 0x1B);
        if byte < 0x20 && !is_allowed_control {
            suspicious_control_bytes += 1;
        }
    }

    // Integer arithmetic avoids floating-point rounding: suspicious / total > 30%
    if suspicious_control_bytes * 10 > window.len() * 3 {
        ContentKind::Binary
    } else {
        ContentKind::Text
    }
}

/// Detects the dominant line-ending style in a byte buffer.
///
/// Tracks occurrences of `CRLF` (`\r\n`), standalone `LF` (`\n`), and standalone `CR` (`\r`).
pub fn detect_line_ending(sample: &[u8]) -> LineEnding {
    let mut has_crlf = false;
    let mut has_lf = false;
    let mut has_cr = false;

    let mut idx = 0;
    while idx < sample.len() {
        match sample[idx] {
            b'\r' => {
                if idx + 1 < sample.len() && sample[idx + 1] == b'\n' {
                    has_crlf = true;
                    idx += 2;
                    continue;
                } else {
                    has_cr = true;
                }
            }
            b'\n' => {
                has_lf = true;
            }
            _ => {}
        }
        idx += 1;
    }

    match (has_crlf, has_lf, has_cr) {
        (false, false, false) => LineEnding::None,
        (true, false, false) => LineEnding::Crlf,
        (false, true, false) => LineEnding::Lf,
        (false, false, true) => LineEnding::Cr,
        _ => LineEnding::Mixed,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_input_is_text_with_no_line_endings() {
        assert_eq!(detect_content_kind(b""), ContentKind::Text);
        assert_eq!(detect_line_ending(b""), LineEnding::None);
    }

    #[test]
    fn plain_utf8_source_code_is_text() {
        let code = "fn main() {\n    println!(\"Olá ComparePP\");\n}\n".as_bytes();
        assert_eq!(detect_content_kind(code), ContentKind::Text);
        assert_eq!(detect_line_ending(code), LineEnding::Lf);
    }

    #[test]
    fn nul_byte_triggers_binary_classification() {
        let png_header = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR";
        assert_eq!(detect_content_kind(png_header), ContentKind::Binary);
    }

    #[test]
    fn utf16_bom_is_not_misclassified_as_binary() {
        // UTF-16 LE BOM followed by "Hi" (`'H' 0x00 'i' 0x00`)
        let utf16_le = [0xFF, 0xFE, b'H', 0x00, b'i', 0x00];
        assert_eq!(detect_content_kind(&utf16_le), ContentKind::Text);
    }

    #[test]
    fn high_control_byte_ratio_is_binary() {
        let noisy = [0x01u8; 64];
        assert_eq!(detect_content_kind(&noisy), ContentKind::Binary);
    }

    #[test]
    fn detects_crlf_cr_and_mixed_line_endings() {
        assert_eq!(detect_line_ending(b"a\r\nb\r\n"), LineEnding::Crlf);
        assert_eq!(detect_line_ending(b"a\rb\r"), LineEnding::Cr);
        assert_eq!(detect_line_ending(b"a\r\nb\nc"), LineEnding::Mixed);
        assert_eq!(detect_line_ending(b"single line"), LineEnding::None);
    }
}
