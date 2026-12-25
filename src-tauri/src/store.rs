use crate::model::PersistedState;
use std::path::PathBuf;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum StoreError {
    #[error("io: {0}")]
    Io(#[from] std::io::Error),
    #[error("parse: {0}")]
    Parse(#[from] serde_json::Error),
}

pub struct Store {
    path: PathBuf,
}

impl Store {
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }

    pub fn load(&self) -> Result<PersistedState, StoreError> {
        if !self.path.exists() {
            return Ok(PersistedState::default());
        }
        let bytes = std::fs::read(&self.path)?;
        if bytes.is_empty() {
            return Ok(PersistedState::default());
        }
        Ok(serde_json::from_slice(&bytes)?)
    }

    pub fn save(&self, state: &PersistedState) -> Result<(), StoreError> {
        if let Some(parent) = self.path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let tmp = self.path.with_extension("json.tmp");
        let bytes = serde_json::to_vec_pretty(state)?;
        std::fs::write(&tmp, &bytes)?;
        std::fs::rename(&tmp, &self.path)?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::Cmd;
    use tempfile::TempDir;

    fn tmp_store() -> (TempDir, Store) {
        let dir = TempDir::new().unwrap();
        let path = dir.path().join("state.json");
        (dir, Store::new(path))
    }

    #[test]
    fn load_missing_file_returns_default() {
        let (_dir, store) = tmp_store();
        let state = store.load().unwrap();
        assert!(state.cmds.is_empty());
    }

    #[test]
    fn save_then_load_round_trips() {
        let (_dir, store) = tmp_store();
        let mut state = PersistedState::default();
        state.cmds.push(Cmd::new("a".into(), "echo a".into()));
        store.save(&state).unwrap();

        let loaded = store.load().unwrap();
        assert_eq!(loaded.cmds.len(), 1);
        assert_eq!(loaded.cmds[0].name, "a");
    }

    #[test]
    fn save_is_atomic_via_tmp_rename() {
        let (_dir, store) = tmp_store();
        let state = PersistedState::default();
        store.save(&state).unwrap();
        let tmp = store.path.with_extension("json.tmp");
        assert!(!tmp.exists());
    }

    #[test]
    fn load_empty_file_returns_default() {
        let (dir, store) = tmp_store();
        std::fs::write(dir.path().join("state.json"), "").unwrap();
        let state = store.load().unwrap();
        assert!(state.cmds.is_empty());
    }
}
