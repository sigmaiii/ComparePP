//! Thread-safe application state managed by Tauri across IPC commands.
//!
//! In Rust, Tauri commands can run concurrently on worker threads, so shared state
//! must be `Send + Sync`. We use `AtomicU64` for lock-free counters and `Mutex<T>`
//! when interior mutability is needed for collections.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

/// Shared state registered with `tauri::Builder::manage(AppState::default())`.
#[derive(Debug, Default)]
pub struct AppState {
    ipc_call_count: AtomicU64,
    recent_sessions: Mutex<Vec<String>>,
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
