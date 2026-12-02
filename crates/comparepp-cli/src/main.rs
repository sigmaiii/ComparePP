//! `comparepp` CLI binary.
//!
//! Uses `clap` derive macros to parse terminal invocations such as:
//! - `comparepp info [--json]`
//! - `comparepp folder <LEFT> <RIGHT>`
//! - `comparepp diff <LEFT> <RIGHT>`
//! - `comparepp merge <BASE> <LOCAL> <REMOTE> <OUTPUT>`

use std::path::PathBuf;
use std::process::ExitCode;

use clap::{Parser, Subcommand};
use comparepp_core::app_info;

#[derive(Debug, Parser)]
#[command(
    name = "comparepp",
    version,
    about = "ComparePP — fast side-by-side file, binary, and folder comparison tool"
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
    /// Compare two directories side by side (implemented in Milestone 1).
    Folder { left: PathBuf, right: PathBuf },
    /// Compare two files side by side (text or binary; implemented in Milestones 2–3).
    Diff { left: PathBuf, right: PathBuf },
    /// Perform a 3-way merge for Git mergetool integration (implemented in Milestone 4).
    Merge {
        base: PathBuf,
        local: PathBuf,
        remote: PathBuf,
        output: PathBuf,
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
        Commands::Folder { left, right } => {
            println!(
                "[Milestone 1 pending] Folder compare scheduled for '{}' <-> '{}'",
                left.display(),
                right.display()
            );
            ExitCode::SUCCESS
        }
        Commands::Diff { left, right } => {
            println!(
                "[Milestone 2/3 pending] File diff scheduled for '{}' <-> '{}'",
                left.display(),
                right.display()
            );
            ExitCode::SUCCESS
        }
        Commands::Merge {
            base,
            local,
            remote,
            output,
        } => {
            println!(
                "[Milestone 4 pending] 3-way merge scheduled: base='{}', local='{}', remote='{}' -> '{}'",
                base.display(),
                local.display(),
                remote.display(),
                output.display()
            );
            ExitCode::SUCCESS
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
        assert!(matches!(cli.command, Commands::Merge { .. }));
    }
}
