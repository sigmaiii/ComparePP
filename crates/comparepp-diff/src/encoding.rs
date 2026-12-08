use std::path::Path;
use serde::{Deserialize, Serialize};
use comparepp_core::{CompareError, LineEnding, Result};
use crate::{profile_document, DocumentProfile};

/// Represents a text document read from disk with its detected encoding and profile.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DecodedDocument {
    pub text: String,
    pub encoding: String,
    pub profile: DocumentProfile,
}

/// Decodes raw file bytes into a `DecodedDocument`, handling BOMs and character encodings.
pub fn decode_bytes(bytes: &[u8]) -> DecodedDocument {
    let profile = profile_document(bytes);

    let (encoding, payload) = if let Some((enc, bom_len)) = encoding_rs::Encoding::for_bom(bytes) {
        (enc, &bytes[bom_len..])
    } else {
        (encoding_rs::UTF_8, bytes)
    };

    let (cow, detected_enc, had_errors) = encoding.decode(payload);
    let (final_encoding, final_text) = if had_errors && encoding == encoding_rs::UTF_8 {
        // Fallback to WINDOWS_1252 if UTF-8 decode failed
        let (cow_w1252, w1252_enc, _) = encoding_rs::WINDOWS_1252.decode(bytes);
        (w1252_enc.name().to_string(), cow_w1252.into_owned())
    } else {
        (detected_enc.name().to_string(), cow.into_owned())
    };

    DecodedDocument {
        text: final_text,
        encoding: final_encoding,
        profile,
    }
}

/// Reads a text file from disk and decodes its contents.
pub fn read_text_file(path: &Path) -> Result<DecodedDocument> {
    let bytes = std::fs::read(path).map_err(|source| CompareError::IoWithPath {
        path: path.to_path_buf(),
        source,
    })?;
    Ok(decode_bytes(&bytes))
}

/// Normalizes line endings of a text string to a target `LineEnding`.
pub fn normalize_line_endings(text: &str, target: LineEnding) -> String {
    let sep = match target {
        LineEnding::Crlf => "\r\n",
        LineEnding::Lf => "\n",
        LineEnding::Cr => "\r",
        LineEnding::None | LineEnding::Mixed => "\n",
    };

    let normalized_lf = text.replace("\r\n", "\n").replace('\r', "\n");
    if sep == "\n" {
        normalized_lf
    } else {
        normalized_lf.replace('\n', sep)
    }
}

/// Saves text content to a file, applying the specified `LineEnding` normalization.
pub fn save_text_file(path: &Path, content: &str, line_ending: LineEnding) -> Result<()> {
    let normalized = if matches!(line_ending, LineEnding::None | LineEnding::Mixed) {
        content.to_string()
    } else {
        normalize_line_endings(content, line_ending)
    };
    std::fs::write(path, normalized.as_bytes()).map_err(|source| CompareError::IoWithPath {
        path: path.to_path_buf(),
        source,
    })
}
