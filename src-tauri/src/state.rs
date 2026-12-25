use crate::model::{Cmd, CmdId, PersistedState, Settings};
use crate::runner::OutputBuffer;
use crate::store::{Store, StoreError};
use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex};

pub struct AppState {
    pub store: Store,
    pub inner: Arc<Mutex<Inner>>,
    pub running: Arc<Mutex<RunningHandles>>,
    pub buffers: Arc<Mutex<Buffers>>,
}

pub struct Inner {
    pub cmds: Vec<Cmd>,
    pub settings: Settings,
    pub folders: Vec<String>,
}

/// What the sidebar needs after a folder change: both may have changed.
#[derive(serde::Serialize)]
pub struct Layout {
    pub cmds: Vec<Cmd>,
    pub folders: Vec<String>,
}

impl Inner {
    pub fn layout(&self) -> Layout {
        Layout {
            cmds: self.cmds.clone(),
            folders: self.folders.clone(),
        }
    }

    /// Trim, drop blanks and duplicates, and append any folder a cmd points
    /// at that isn't listed yet (e.g. typed as a new name in the edit dialog).
    pub fn normalize_folders(&mut self) {
        let mut seen = HashSet::new();
        let listed = std::mem::take(&mut self.folders);
        let used = self.cmds.iter().filter_map(|c| c.group.clone());
        self.folders = listed
            .into_iter()
            .map(|f| f.trim().to_string())
            .chain(used)
            .filter(|f| !f.is_empty() && seen.insert(f.clone()))
            .collect();
    }

    /// Replace the folder list (create, reorder, ...). Folders still in use
    /// by a cmd can't be dropped this way; use `delete_folder`.
    pub fn set_folders(&mut self, folders: Vec<String>) {
        self.folders = folders;
        self.normalize_folders();
    }

    /// Renaming onto an existing folder merges the two.
    pub fn rename_folder(&mut self, from: &str, to: &str) -> Result<(), String> {
        let to = to.trim();
        if to.is_empty() {
            return Err("folder name can't be empty".into());
        }
        for f in &mut self.folders {
            if f == from {
                *f = to.to_string();
            }
        }
        for c in &mut self.cmds {
            if c.group.as_deref() == Some(from) {
                c.group = Some(to.to_string());
            }
        }
        self.normalize_folders();
        Ok(())
    }

    /// Removes the folder; its cmds are kept and become ungrouped.
    pub fn delete_folder(&mut self, name: &str) {
        self.folders.retain(|f| f != name);
        for c in &mut self.cmds {
            if c.group.as_deref() == Some(name) {
                c.group = None;
            }
        }
    }
}

pub struct RunningHandles {
    pub killers: HashMap<CmdId, Box<dyn FnOnce() + Send>>,
    pub manually_stopped: HashSet<CmdId>,
}

pub struct Buffers {
    pub by_cmd: HashMap<CmdId, OutputBuffer>,
}

impl AppState {
    pub fn new(store: Store) -> Result<Self, StoreError> {
        let persisted = store.load()?;
        let mut cmds = persisted.cmds;
        for cmd in &mut cmds {
            cmd.normalize();
        }
        let mut inner = Inner {
            cmds,
            settings: persisted.settings,
            folders: persisted.folders,
        };
        inner.normalize_folders();
        Ok(Self {
            store,
            inner: Arc::new(Mutex::new(inner)),
            running: Arc::new(Mutex::new(RunningHandles {
                killers: HashMap::new(),
                manually_stopped: HashSet::new(),
            })),
            buffers: Arc::new(Mutex::new(Buffers {
                by_cmd: HashMap::new(),
            })),
        })
    }

    pub fn snapshot(&self) -> PersistedState {
        let inner = self.inner.lock().unwrap();
        PersistedState {
            cmds: inner.cmds.clone(),
            settings: inner.settings.clone(),
            folders: inner.folders.clone(),
        }
    }

    pub fn persist(&self) -> Result<(), StoreError> {
        self.store.save(&self.snapshot())
    }

    pub fn cmd_by_id(&self, id: &str) -> Option<Cmd> {
        self.inner
            .lock()
            .unwrap()
            .cmds
            .iter()
            .find(|c| c.id == id)
            .cloned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn fresh() -> (TempDir, AppState) {
        let dir = TempDir::new().unwrap();
        let store = Store::new(dir.path().join("state.json"));
        (dir, AppState::new(store).unwrap())
    }

    fn inner_with(groups: &[Option<&str>], folders: &[&str]) -> Inner {
        Inner {
            cmds: groups
                .iter()
                .map(|g| {
                    let mut c = Cmd::new("c".into(), "echo".into());
                    c.group = g.map(String::from);
                    c
                })
                .collect(),
            settings: Settings::default(),
            folders: folders.iter().map(|s| s.to_string()).collect(),
        }
    }

    #[test]
    fn normalize_folders_keeps_empty_dedupes_and_adds_used() {
        let mut inner = inner_with(&[Some("Web"), None], &[" Empty ", "Empty", ""]);
        inner.normalize_folders();
        assert_eq!(inner.folders, ["Empty", "Web"]);
    }

    #[test]
    fn set_folders_reorders_but_cannot_drop_used_folder() {
        let mut inner = inner_with(&[Some("A")], &["A", "B"]);
        inner.set_folders(vec!["B".into()]);
        assert_eq!(inner.folders, ["B", "A"]);
    }

    #[test]
    fn rename_folder_updates_cmds_and_merges_into_existing() {
        let mut inner = inner_with(&[Some("A"), Some("B")], &["A", "B"]);
        inner.rename_folder("A", " C ").unwrap();
        assert_eq!(inner.folders, ["C", "B"]);
        assert_eq!(inner.cmds[0].group.as_deref(), Some("C"));
        inner.rename_folder("C", "B").unwrap();
        assert_eq!(inner.folders, ["B"]);
        assert!(inner.cmds.iter().all(|c| c.group.as_deref() == Some("B")));
        assert!(inner.rename_folder("B", "  ").is_err());
    }

    #[test]
    fn delete_folder_ungroups_its_cmds() {
        let mut inner = inner_with(&[Some("A"), Some("B")], &["A", "B"]);
        inner.delete_folder("A");
        assert_eq!(inner.folders, ["B"]);
        assert_eq!(inner.cmds.len(), 2);
        assert_eq!(inner.cmds[0].group, None);
    }

    #[test]
    fn snapshot_reflects_inner_state() {
        let (_d, state) = fresh();
        state
            .inner
            .lock()
            .unwrap()
            .cmds
            .push(Cmd::new("a".into(), "echo a".into()));
        let snap = state.snapshot();
        assert_eq!(snap.cmds.len(), 1);
    }

    #[test]
    fn persist_then_reload_in_new_state_keeps_data() {
        let (dir, state) = fresh();
        state
            .inner
            .lock()
            .unwrap()
            .cmds
            .push(Cmd::new("a".into(), "echo a".into()));
        state.persist().unwrap();

        let store2 = Store::new(dir.path().join("state.json"));
        let state2 = AppState::new(store2).unwrap();
        assert_eq!(state2.inner.lock().unwrap().cmds.len(), 1);
    }

    #[test]
    fn loading_persisted_state_heals_empty_cwd_and_url() {
        let dir = TempDir::new().unwrap();
        let path = dir.path().join("state.json");
        let mut cmd = Cmd::new("a".into(), "echo a".into());
        cmd.cwd = Some("".into());
        cmd.url = Some("   ".into());
        let mut persisted = crate::model::PersistedState::default();
        persisted.cmds.push(cmd);
        std::fs::write(&path, serde_json::to_vec(&persisted).unwrap()).unwrap();

        let store = Store::new(path);
        let state = AppState::new(store).unwrap();
        let inner = state.inner.lock().unwrap();
        assert_eq!(inner.cmds[0].cwd, None);
        assert_eq!(inner.cmds[0].url, None);
    }

    #[test]
    fn loading_state_from_a_version_that_persisted_a_sudo_password_ignores_it() {
        // Older builds had a `sudo_password` field on Settings. It's gone now, but a
        // state.json written by one of those builds may still have the key on disk.
        let dir = TempDir::new().unwrap();
        let path = dir.path().join("state.json");
        std::fs::write(
            &path,
            r#"{"cmds":[],"settings":{"env_path":"/opt/bin","sudo_password":"hunter2","output_rows_limit":500,"theme":"system"}}"#,
        )
        .unwrap();

        let store = Store::new(path);
        let state = AppState::new(store).unwrap();
        assert_eq!(state.inner.lock().unwrap().settings.env_path, "/opt/bin");
    }
}
