use crate::model::{Cmd, CmdId};
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub fn list_cmds(state: State<'_, AppState>) -> Vec<Cmd> {
    state.inner.lock().unwrap().cmds.clone()
}

#[tauri::command]
pub fn save_cmd(state: State<'_, AppState>, mut cmd: Cmd) -> Result<Cmd, String> {
    cmd.normalize();
    {
        let mut inner = state.inner.lock().unwrap();
        if let Some(existing) = inner.cmds.iter_mut().find(|c| c.id == cmd.id) {
            *existing = cmd.clone();
        } else {
            inner.cmds.push(cmd.clone());
        }
        inner.normalize_folders();
    }
    state.persist().map_err(|e| e.to_string())?;
    Ok(cmd)
}

#[tauri::command]
pub fn delete_cmd(state: State<'_, AppState>, id: CmdId) -> Result<(), String> {
    // Stop it first, if running — otherwise deleting it orphans the process
    // (nothing left in the UI can stop it) and leaks its killer/output buffer
    // forever, since the id is never reused.
    let killer = {
        let mut running = state.running.lock().unwrap();
        running.manually_stopped.insert(id.clone());
        running.killers.remove(&id)
    };
    if let Some(killer) = killer {
        killer();
    }
    state.buffers.lock().unwrap().by_cmd.remove(&id);
    {
        let mut inner = state.inner.lock().unwrap();
        inner.cmds.retain(|c| c.id != id);
    }
    state.persist().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reorder_cmds(state: State<'_, AppState>, ids: Vec<CmdId>) -> Result<(), String> {
    {
        let mut inner = state.inner.lock().unwrap();
        let by_id: std::collections::HashMap<_, _> =
            inner.cmds.iter().cloned().map(|c| (c.id.clone(), c)).collect();
        let reordered: Vec<Cmd> =
            ids.iter().filter_map(|id| by_id.get(id).cloned()).collect();
        if reordered.len() == inner.cmds.len() {
            inner.cmds = reordered;
        } else {
            return Err("reorder list mismatch".into());
        }
    }
    state.persist().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Store;
    use tempfile::TempDir;

    fn fresh_state() -> (TempDir, AppState) {
        let dir = TempDir::new().unwrap();
        let store = Store::new(dir.path().join("s.json"));
        (dir, AppState::new(store).unwrap())
    }

    fn call_save(state: &AppState, mut cmd: Cmd) -> Result<Cmd, String> {
        cmd.normalize();
        {
            let mut inner = state.inner.lock().unwrap();
            if let Some(existing) = inner.cmds.iter_mut().find(|c| c.id == cmd.id) {
                *existing = cmd.clone();
            } else {
                inner.cmds.push(cmd.clone());
            }
        }
        state.persist().map_err(|e| e.to_string())?;
        Ok(cmd)
    }

    #[test]
    fn save_inserts_new_cmd() {
        let (_d, state) = fresh_state();
        call_save(&state, Cmd::new("a".into(), "echo a".into())).unwrap();
        assert_eq!(state.inner.lock().unwrap().cmds.len(), 1);
    }

    #[test]
    fn save_normalizes_empty_cwd_to_none() {
        let (_d, state) = fresh_state();
        let mut cmd = Cmd::new("a".into(), "echo a".into());
        cmd.cwd = Some("".into());
        let saved = call_save(&state, cmd).unwrap();
        assert_eq!(saved.cwd, None);
        assert_eq!(state.inner.lock().unwrap().cmds[0].cwd, None);
    }

    #[test]
    fn save_updates_existing_by_id() {
        let (_d, state) = fresh_state();
        let mut cmd = Cmd::new("a".into(), "echo a".into());
        call_save(&state, cmd.clone()).unwrap();
        cmd.name = "renamed".into();
        call_save(&state, cmd.clone()).unwrap();
        let inner = state.inner.lock().unwrap();
        assert_eq!(inner.cmds.len(), 1);
        assert_eq!(inner.cmds[0].name, "renamed");
    }

    fn call_delete(state: &AppState, id: &str) {
        let killer = {
            let mut running = state.running.lock().unwrap();
            running.manually_stopped.insert(id.to_string());
            running.killers.remove(id)
        };
        if let Some(killer) = killer {
            killer();
        }
        state.buffers.lock().unwrap().by_cmd.remove(id);
        {
            let mut inner = state.inner.lock().unwrap();
            inner.cmds.retain(|c| c.id != id);
        }
        state.persist().unwrap();
    }

    #[test]
    fn delete_removes_and_persists() {
        let (dir, state) = fresh_state();
        let cmd = Cmd::new("a".into(), "echo a".into());
        let id = cmd.id.clone();
        call_save(&state, cmd).unwrap();
        call_delete(&state, &id);
        assert!(state.inner.lock().unwrap().cmds.is_empty());

        let store2 = Store::new(dir.path().join("s.json"));
        let state2 = AppState::new(store2).unwrap();
        assert!(state2.inner.lock().unwrap().cmds.is_empty());
    }

    #[test]
    fn delete_stops_a_running_process_and_frees_its_buffer() {
        use crate::runner::OutputBuffer;
        use std::sync::atomic::{AtomicBool, Ordering};

        let (_d, state) = fresh_state();
        let cmd = Cmd::new("a".into(), "echo a".into());
        let id = cmd.id.clone();
        call_save(&state, cmd).unwrap();

        let killed = std::sync::Arc::new(AtomicBool::new(false));
        let killed2 = killed.clone();
        state
            .running
            .lock()
            .unwrap()
            .killers
            .insert(id.clone(), Box::new(move || killed2.store(true, Ordering::SeqCst)));
        state
            .buffers
            .lock()
            .unwrap()
            .by_cmd
            .insert(id.clone(), OutputBuffer::new(10));

        call_delete(&state, &id);

        assert!(killed.load(Ordering::SeqCst), "delete must kill a running process");
        assert!(!state.running.lock().unwrap().killers.contains_key(&id));
        assert!(!state.buffers.lock().unwrap().by_cmd.contains_key(&id));
        assert!(state.inner.lock().unwrap().cmds.is_empty());
    }

    #[test]
    fn reorder_respects_supplied_order() {
        let (_d, state) = fresh_state();
        let a = Cmd::new("a".into(), "1".into());
        let b = Cmd::new("b".into(), "2".into());
        let c = Cmd::new("c".into(), "3".into());
        call_save(&state, a.clone()).unwrap();
        call_save(&state, b.clone()).unwrap();
        call_save(&state, c.clone()).unwrap();

        let new_order = vec![c.id.clone(), a.id.clone(), b.id.clone()];
        {
            let mut inner = state.inner.lock().unwrap();
            let by_id: std::collections::HashMap<_, _> =
                inner.cmds.iter().cloned().map(|cmd| (cmd.id.clone(), cmd)).collect();
            inner.cmds = new_order.iter().filter_map(|id| by_id.get(id).cloned()).collect();
        }
        let inner = state.inner.lock().unwrap();
        assert_eq!(inner.cmds[0].name, "c");
        assert_eq!(inner.cmds[1].name, "a");
        assert_eq!(inner.cmds[2].name, "b");
    }
}
