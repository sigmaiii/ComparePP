//! `comparepp` CLI binary.
//!
//! Uses `clap` derive macros to parse terminal invocations such as:
//! - `comparepp info [--json]`
//! - `comparepp folder <LEFT> <RIGHT>`
//! - `comparepp diff <LEFT> <RIGHT>`
//! - `comparepp merge <BASE> <LOCAL> <REMOTE> <OUTPUT>`

use std::path::PathBuf;
use std::process::ExitCode;
use std::sync::atomic::AtomicBool;

use clap::{Parser, Subcommand};
use comparepp_core::app_info;
use comparepp_folder::{CompareRule, FolderCompareOptions};

#[derive(Debug, Parser)]
#[command(
    name = "comparepp",
    version,
    about = "CompareApp — fast side-by-side file, binary, and folder comparison tool"
)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Debug, Subcommand)]
enum Commands {
    /// Print compiled engine version, platform, and capability metadata.
    Info {
        /// Output machine-readable JSON instead of formatted text.
        #[arg(long)]
        json: bool,
    },
    /// Compare two directories side by side.
    Folder {
        left: PathBuf,
        right: PathBuf,
        /// Comparison rule (metadata|crc32|blake3|binary)
        #[arg(long, default_value = "metadata")]
        rule: String,
        /// Output machine-readable JSON instead of formatted text.
        #[arg(long)]
        json: bool,
    },
    /// Compare two files side by side.
    Diff {
        left: PathBuf,
        right: PathBuf,
        #[arg(long)]
        ignore_whitespace: bool,
        #[arg(long)]
        ignore_case: bool,
        #[arg(long)]
        ignore_eol: bool,
        #[arg(long)]
        binary: bool,
        #[arg(long)]
        json: bool,
    },
    /// Perform a 3-way merge for Git mergetool integration.
    Merge {
        base: PathBuf,
        local: PathBuf,
        remote: PathBuf,
        output: PathBuf,
        /// Output machine-readable JSON instead of formatted text.
        #[arg(long)]
        json: bool,
    },
}

fn main() -> ExitCode {
    let cli = Cli::parse();

    match cli.command {
        Commands::Info { json } => {
            let info = app_info();
            if json {
                match serde_json::to_string_pretty(&info) {
                    Ok(rendered) => println!("{rendered}"),
                    Err(err) => {
                        eprintln!("Failed to serialize app info: {err}");
                        return ExitCode::FAILURE;
                    }
                }
            } else {
                println!("{} v{} ({}/{})", info.name, info.version, info.platform, info.arch);
                println!("Capabilities: {}", info.capabilities.join(", "));
            }
            ExitCode::SUCCESS
        }
        Commands::Folder { left, right, rule, json } => {
            let compare_rule = match rule.to_lowercase().as_str() {
                "metadata" => CompareRule::Metadata,
                "crc32" => CompareRule::Crc32,
                "blake3" => CompareRule::Blake3,
                "binary" | "binarybytebybyte" => CompareRule::BinaryByteByByte,
                other => {
                    eprintln!("Unknown comparison rule: '{other}'. Expected metadata|crc32|blake3|binary");
                    return ExitCode::FAILURE;
                }
            };

            let options = FolderCompareOptions {
                rule: compare_rule,
                ..Default::default()
            };
            let cancel = AtomicBool::new(false);

            match comparepp_folder::compare_folders(&left, &right, &options, &cancel, |_| {}) {
                Ok(result) => {
                    if json {
                        match serde_json::to_string_pretty(&result) {
                            Ok(rendered) => println!("{rendered}"),
                            Err(err) => {
                                eprintln!("Failed to serialize folder compare result: {err}");
                                return ExitCode::FAILURE;
                            }
                        }
                    } else {
                        println!("Folder Comparison: '{}' <-> '{}'", left.display(), right.display());
                        println!(
                            "Summary: Identical: {}, Different: {}, LeftOnly: {}, RightOnly: {}, TypeMismatch: {}, Errors: {}",
                            result.summary.identical,
                            result.summary.different,
                            result.summary.left_only,
                            result.summary.right_only,
                            result.summary.type_mismatch,
                            result.summary.errors
                        );
                        for entry in &result.entries {
                            if entry.status != comparepp_folder::EntryStatus::Identical {
                                println!("[{:?}] {}", entry.status, entry.relative_path);
                            }
                        }
                    }

                    let s = &result.summary;
                    if s.different == 0 && s.left_only == 0 && s.right_only == 0 && s.type_mismatch == 0 && s.errors == 0 {
                        ExitCode::SUCCESS
                    } else {
                        ExitCode::FAILURE
                    }
                }
                Err(err) => {
                    eprintln!("Folder comparison failed: {err}");
                    ExitCode::FAILURE
                }
            }
        }
        Commands::Diff {
            left,
            right,
            ignore_whitespace,
            ignore_case,
            ignore_eol,
            binary,
            json,
        } => {
            if binary {
                let cancel = AtomicBool::new(false);
                match comparepp_binary::scan_binary_diff_map(&left, &right, &cancel) {
                    Ok(summary) => {
                        if json {
                            match serde_json::to_string_pretty(&summary) {
                                Ok(rendered) => println!("{rendered}"),
                                Err(err) => {
                                    eprintln!("Failed to serialize binary diff result: {err}");
                                    return ExitCode::FAILURE;
                                }
                            }
                        } else {
                            println!("Binary Comparison: '{}' <-> '{}'", left.display(), right.display());
                            println!(
                                "Summary: Left length: {}, Right length: {}, Total diff bytes: {}, Cancelled: {}",
                                summary.left_length, summary.right_length, summary.total_diff_bytes, summary.cancelled
                            );
                            for range in &summary.diff_ranges {
                                println!("  Diff range: [{}, {})", range.start, range.end);
                            }
                        }

                        if summary.total_diff_bytes == 0 {
                            ExitCode::SUCCESS
                        } else {
                            ExitCode::FAILURE
                        }
                    }
                    Err(err) => {
                        eprintln!("Binary comparison failed: {err}");
                        ExitCode::FAILURE
                    }
                }
            } else {
                let options = comparepp_diff::TextDiffOptions {
                    ignore_whitespace,
                    ignore_line_endings: ignore_eol,
                    ignore_case,
                    ..Default::default()
                };

                match comparepp_diff::diff_files(&left, &right, &options) {
                    Ok(result) => {
                        if json {
                            match serde_json::to_string_pretty(&result) {
                                Ok(rendered) => println!("{rendered}"),
                                Err(err) => {
                                    eprintln!("Failed to serialize text diff result: {err}");
                                    return ExitCode::FAILURE;
                                }
                            }
                        } else {
                            println!("Text Comparison: '{}' <-> '{}'", left.display(), right.display());
                            println!(
                                "Summary: Equal lines: {}, Changed hunks: {}",
                                result.equal_lines, result.changed_hunks
                            );
                            for hunk in &result.hunks {
                                if hunk.kind != comparepp_diff::DiffHunkKind::Equal {
                                    println!(
                                        "  Hunk #{}: {:?}, rows {}..{}",
                                        hunk.id, hunk.kind, hunk.start_row, hunk.end_row
                                    );
                                }
                            }
                            for row in &result.rows {
                                if row.kind != comparepp_diff::DiffHunkKind::Equal {
                                    let l_num = row.left_line_number.map(|n| n.to_string()).unwrap_or_else(|| "-".into());
                                    let r_num = row.right_line_number.map(|n| n.to_string()).unwrap_or_else(|| "-".into());
                                    let sign = match row.kind {
                                        comparepp_diff::DiffHunkKind::Insert => "+",
                                        comparepp_diff::DiffHunkKind::Delete => "-",
                                        comparepp_diff::DiffHunkKind::Replace => "~",
                                        comparepp_diff::DiffHunkKind::Equal => " ",
                                    };
                                    println!("  {} L{} R{} | L: {:?} | R: {:?}", sign, l_num, r_num, row.left_text, row.right_text);
                                }
                            }
                        }

                        if result.changed_hunks == 0 {
                            ExitCode::SUCCESS
                        } else {
                            ExitCode::FAILURE
                        }
                    }
                    Err(err) => {
                        eprintln!("Text comparison failed: {err}");
                        ExitCode::FAILURE
                    }
                }
            }
        }
        Commands::Merge {
            base,
            local,
            remote,
            output,
            json,
        } => {
            match comparepp_diff::merge_files(&base, &local, &remote) {
                Ok(result) => {
                    if let Err(err) = comparepp_diff::save_text_file(&output, &result.merged_text, result.base_line_ending) {
                        eprintln!("Failed to write merged output to '{}': {err}", output.display());
                        return ExitCode::FAILURE;
                    }

                    if json {
                        match serde_json::to_string_pretty(&result) {
                            Ok(rendered) => println!("{rendered}"),
                            Err(err) => {
                                eprintln!("Failed to serialize merge result: {err}");
                                return ExitCode::FAILURE;
                            }
                        }
                    } else {
                        println!("3-way Merge: base='{}', local='{}', remote='{}' -> '{}'", base.display(), local.display(), remote.display(), output.display());
                        println!("Summary: Regions: {}, Conflicts: {}, Output: '{}'", result.regions.len(), result.conflict_count, output.display());
                    }

                    if result.conflict_count == 0 {
                        ExitCode::SUCCESS
                    } else {
                        ExitCode::FAILURE
                    }
                }
                Err(err) => {
                    eprintln!("3-way merge failed: {err}");
                    ExitCode::FAILURE
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_info_json_flag() {
        let cli = Cli::try_parse_from(["comparepp", "info", "--json"]).unwrap();
        assert!(matches!(cli.command, Commands::Info { json: true }));
    }

    #[test]
    fn parses_merge_four_paths() {
        let cli = Cli::try_parse_from([
            "comparepp",
            "merge",
            "base.txt",
            "local.txt",
            "remote.txt",
            "merged.txt",
        ])
        .unwrap();
        match cli.command {
            Commands::Merge { base, local, remote, output, json } => {
                assert_eq!(base, PathBuf::from("base.txt"));
                assert_eq!(local, PathBuf::from("local.txt"));
                assert_eq!(remote, PathBuf::from("remote.txt"));
                assert_eq!(output, PathBuf::from("merged.txt"));
                assert!(!json);
            }
            _ => panic!("Expected Commands::Merge"),
        }
    }

    #[test]
    fn parses_merge_command_with_json_flag() {
        let cli = Cli::try_parse_from([
            "comparepp",
            "merge",
            "base.txt",
            "local.txt",
            "remote.txt",
            "merged.txt",
            "--json",
        ])
        .unwrap();
        match cli.command {
            Commands::Merge { base, local, remote, output, json } => {
                assert_eq!(base, PathBuf::from("base.txt"));
                assert_eq!(local, PathBuf::from("local.txt"));
                assert_eq!(remote, PathBuf::from("remote.txt"));
                assert_eq!(output, PathBuf::from("merged.txt"));
                assert!(json);
            }
            _ => panic!("Expected Commands::Merge"),
        }
    }

    #[test]
    fn parses_folder_command_with_options() {
        let cli = Cli::try_parse_from([
            "comparepp",
            "folder",
            "left_dir",
            "right_dir",
            "--rule",
            "crc32",
            "--json",
        ])
        .unwrap();
        match cli.command {
            Commands::Folder { left, right, rule, json } => {
                assert_eq!(left, PathBuf::from("left_dir"));
                assert_eq!(right, PathBuf::from("right_dir"));
                assert_eq!(rule, "crc32");
                assert!(json);
            }
            _ => panic!("Expected Commands::Folder"),
        }
    }

    #[test]
    fn parses_diff_command_with_options() {
        let cli = Cli::try_parse_from([
            "comparepp",
            "diff",
            "left.txt",
            "right.txt",
            "--ignore-whitespace",
            "--ignore-case",
            "--ignore-eol",
            "--json",
        ])
        .unwrap();
        match cli.command {
            Commands::Diff { left, right, ignore_whitespace, ignore_case, ignore_eol, binary, json } => {
                assert_eq!(left, PathBuf::from("left.txt"));
                assert_eq!(right, PathBuf::from("right.txt"));
                assert!(ignore_whitespace);
                assert!(ignore_case);
                assert!(ignore_eol);
                assert!(!binary);
                assert!(json);
            }
            _ => panic!("Expected Commands::Diff"),
        }
    }

    #[test]
    fn parses_diff_binary_command() {
        let cli = Cli::try_parse_from([
            "comparepp",
            "diff",
            "left.bin",
            "right.bin",
            "--binary",
            "--json",
        ])
        .unwrap();
        match cli.command {
            Commands::Diff { left, right, binary, json, .. } => {
                assert_eq!(left, PathBuf::from("left.bin"));
                assert_eq!(right, PathBuf::from("right.bin"));
                assert!(binary);
                assert!(json);
            }
            _ => panic!("Expected Commands::Diff"),
        }
    }
}
