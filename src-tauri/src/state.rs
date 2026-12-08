//! Thread-safe application state managed by Tauri across IPC commands.
//!
//! In Rust, Tauri commands can run concurrently on worker threads, so shared state
//! must be `Send + Sync`. We use `AtomicU64` for lock-free counters and `Mutex<T>`
//! when interior mutability is needed for collections.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

/// Shared state registered with `tauri::Builder::manage(AppState::default())`.
#[derive(Debug)]
pub struct AppState {
    ipc_call_count: AtomicU64,
    recent_sessions: Mutex<Vec<String>>,
    folder_scan_cancel: Arc<AtomicBool>,
    binary_scan_cancel: Arc<AtomicBool>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            ipc_call_count: AtomicU64::new(0),
            recent_sessions: Mutex::new(Vec::new()),
            folder_scan_cancel: Arc::new(AtomicBool::new(false)),
            binary_scan_cancel: Arc::new(AtomicBool::new(false)),
        }
    }
}

impl AppState {
    /// Atomically increments and returns the total number of IPC calls served in this run.
    pub fn record_ipc_call(&self) -> u64 {
        self.ipc_call_count.fetch_add(1, Ordering::Relaxed) + 1
    }

    /// Reads the current IPC call count without modifying it.
    pub fn ipc_call_count(&self) -> u64 {
        self.ipc_call_count.load(Ordering::Relaxed)
    }

    /// Records a session label in the recent-session list (capped at 10 entries).
    pub fn push_recent_session(&self, label: String) {
        if let Ok(mut guard) = self.recent_sessions.lock() {
            guard.retain(|existing| existing != &label);
            guard.insert(0, label);
            guard.truncate(10);
        }
    }

    /// Returns a cloned snapshot of recent session labels.
    pub fn recent_sessions(&self) -> Vec<String> {
        self.recent_sessions
            .lock()
            .map(|guard| guard.clone())
            .unwrap_or_default()
    }

    /// Returns a cloned reference to the folder scan cancellation token.
    pub fn folder_cancel_token(&self) -> Arc<AtomicBool> {
        Arc::clone(&self.folder_scan_cancel)
    }

    /// Resets the folder scan cancellation flag to false.
    pub fn reset_folder_cancel(&self) {
        self.folder_scan_cancel.store(false, Ordering::Relaxed);
    }

    /// Alias for reset_folder_cancel.
    pub fn reset_folder_cancel_token(&self) {
        self.reset_folder_cancel();
    }

    /// Signals cancellation for any active folder scan.
    pub fn cancel_folder_scan(&self) {
        self.folder_scan_cancel.store(true, Ordering::Relaxed);
    }

    /// Returns a cloned reference to the binary scan cancellation token.
    pub fn binary_cancel_token(&self) -> Arc<AtomicBool> {
        Arc::clone(&self.binary_scan_cancel)
    }

    /// Resets the binary scan cancellation flag to false.
    pub fn reset_binary_cancel(&self) {
        self.binary_scan_cancel.store(false, Ordering::Relaxed);
    }

    /// Alias for reset_binary_cancel.
    pub fn reset_binary_cancel_token(&self) {
        self.reset_binary_cancel();
    }

    /// Signals cancellation for any active binary scan.
    pub fn cancel_binary_scan(&self) {
        self.binary_scan_cancel.store(true, Ordering::Relaxed);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_state_tracks_calls_and_recent_sessions() {
        let state = AppState::default();
        assert_eq!(state.ipc_call_count(), 0);
        assert_eq!(state.record_ipc_call(), 1);
        assert_eq!(state.record_ipc_call(), 2);

        state.push_recent_session("Folder: A <-> B".to_string());
        state.push_recent_session("Text: left.rs <-> right.rs".to_string());
        assert_eq!(
            state.recent_sessions(),
            vec![
                "Text: left.rs <-> right.rs".to_string(),
                "Folder: A <-> B".to_string(),
            ]
        );
    }
}
