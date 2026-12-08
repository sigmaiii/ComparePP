//! Sliding-window resyncing binary diff algorithm.

use serde::{Deserialize, Serialize};

/// Operations produced by `resync_binary_diff`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum ResyncDiffOp {
    Equal {
        left_offset: u64,
        right_offset: u64,
        length: usize,
    },
    Insert {
        right_offset: u64,
        length: usize,
    },
    Delete {
        left_offset: u64,
        length: usize,
    },
    Replace {
        left_offset: u64,
        right_offset: u64,
        left_len: usize,
        right_len: usize,
    },
}

/// Computes a resyncing binary diff between `left` and `right` byte slices.
///
/// Advances while bytes match (`Equal`); on mismatch, searches forward up to
/// `window_size` bytes on either side for a matching run of at least `min_match`
/// bytes to resynchronize (`Insert` / `Delete` / `Replace`).
pub fn resync_binary_diff(
    left: &[u8],
    right: &[u8],
    window_size: usize,
    min_match: usize,
) -> Vec<ResyncDiffOp> {
    let mut ops = Vec::new();
    let mut i = 0;
    let mut j = 0;

    while i < left.len() && j < right.len() {
        // Find common prefix (Equal)
        let mut equal_len = 0;
        while i + equal_len < left.len()
            && j + equal_len < right.len()
            && left[i + equal_len] == right[j + equal_len]
        {
            equal_len += 1;
        }

        if equal_len > 0 {
            ops.push(ResyncDiffOp::Equal {
                left_offset: i as u64,
                right_offset: j as u64,
                length: equal_len,
            });
            i += equal_len;
            j += equal_len;
        }

        if i >= left.len() || j >= right.len() {
            break;
        }

        if left[i] != right[j] {
            let max_l = (left.len() - i).min(window_size);
            let max_r = (right.len() - j).min(window_size);

            let mut best_match: Option<(usize, usize, usize)> = None;

            'outer: for total_dist in 1..=(max_l + max_r) {
                for l in 0..=total_dist {
                    let r = total_dist - l;
                    if l > max_l || r > max_r {
                        continue;
                    }
                    if l == 0 && r == 0 {
                        continue;
                    }

                    let rem_left = &left[i + l..];
                    let rem_right = &right[j + r..];

                    let mut match_len = 0;
                    while match_len < rem_left.len()
                        && match_len < rem_right.len()
                        && rem_left[match_len] == rem_right[match_len]
                    {
                        match_len += 1;
                    }

                    if match_len >= min_match
                        || (match_len == rem_left.len() && match_len == rem_right.len())
                        || (rem_left.is_empty() && rem_right.is_empty())
                    {
                        best_match = Some((l, r, match_len));
                        break 'outer;
                    }
                }
            }

            if let Some((l, r, _)) = best_match {
                if l > 0 && r == 0 {
                    ops.push(ResyncDiffOp::Delete {
                        left_offset: i as u64,
                        length: l,
                    });
                } else if l == 0 && r > 0 {
                    ops.push(ResyncDiffOp::Insert {
                        right_offset: j as u64,
                        length: r,
                    });
                } else {
                    ops.push(ResyncDiffOp::Replace {
                        left_offset: i as u64,
                        right_offset: j as u64,
                        left_len: l,
                        right_len: r,
                    });
                }
                i += l;
                j += r;
            } else {
                ops.push(ResyncDiffOp::Replace {
                    left_offset: i as u64,
                    right_offset: j as u64,
                    left_len: 1,
                    right_len: 1,
                });
                i += 1;
                j += 1;
            }
        }
    }

    if i < left.len() && j == right.len() {
        ops.push(ResyncDiffOp::Delete {
            left_offset: i as u64,
            length: left.len() - i,
        });
    } else if i == left.len() && j < right.len() {
        ops.push(ResyncDiffOp::Insert {
            right_offset: j as u64,
            length: right.len() - j,
        });
    }

    ops
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn identical_slices_produce_single_equal() {
        let data = b"Hello, Binary World!";
        let ops = resync_binary_diff(data, data, 16, 3);
        assert_eq!(
            ops,
            vec![ResyncDiffOp::Equal {
                left_offset: 0,
                right_offset: 0,
                length: data.len(),
            }]
        );
    }

    #[test]
    fn inserted_bytes_resync() {
        let left = b"ABCDE";
        let right = b"ABXYCDE"; // inserted "XY" at right index 2
        let ops = resync_binary_diff(left, right, 16, 2);

        assert!(ops.contains(&ResyncDiffOp::Equal {
            left_offset: 0,
            right_offset: 0,
            length: 2,
        }));
        assert!(ops.contains(&ResyncDiffOp::Insert {
            right_offset: 2,
            length: 2,
        }));
        assert!(ops.contains(&ResyncDiffOp::Equal {
            left_offset: 2,
            right_offset: 4,
            length: 3,
        }));
    }

    #[test]
    fn deleted_bytes_resync() {
        let left = b"ABXYCDE"; // deleted "XY" from right / inserted in left
        let right = b"ABCDE";
        let ops = resync_binary_diff(left, right, 16, 2);

        assert!(ops.contains(&ResyncDiffOp::Equal {
            left_offset: 0,
            right_offset: 0,
            length: 2,
        }));
        assert!(ops.contains(&ResyncDiffOp::Delete {
            left_offset: 2,
            length: 2,
        }));
        assert!(ops.contains(&ResyncDiffOp::Equal {
            left_offset: 4,
            right_offset: 2,
            length: 3,
        }));
    }

    #[test]
    fn mid_buffer_replacement() {
        let left = b"ABCDE";
        let right = b"ABZWE"; // CD replaced by ZW
        let ops = resync_binary_diff(left, right, 16, 2);

        assert!(ops.contains(&ResyncDiffOp::Equal {
            left_offset: 0,
            right_offset: 0,
            length: 2,
        }));
        assert!(ops.contains(&ResyncDiffOp::Replace {
            left_offset: 2,
            right_offset: 2,
            left_len: 2,
            right_len: 2,
        }));
        assert!(ops.contains(&ResyncDiffOp::Equal {
            left_offset: 4,
            right_offset: 4,
            length: 1,
        }));
    }
}
