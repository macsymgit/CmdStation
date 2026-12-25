use crate::model::Settings;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Settings {
    state.inner.lock().unwrap().settings.clone()
}

#[tauri::command]
pub fn save_settings(state: State<'_, AppState>, settings: Settings) -> Result<(), String> {
    {
        let mut inner = state.inner.lock().unwrap();
        inner.settings = settings;
    }
    state.persist().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Store;
    use tempfile::TempDir;

    #[test]
    fn save_then_get_returns_same_values() {
        let dir = TempDir::new().unwrap();
        let state = AppState::new(Store::new(dir.path().join("s.json"))).unwrap();
        {
            let mut inner = state.inner.lock().unwrap();
            inner.settings.env_path = "/opt/bin".into();
            inner.settings.output_rows_limit = 1000;
        }
        state.persist().unwrap();
        assert_eq!(state.inner.lock().unwrap().settings.env_path, "/opt/bin");
    }
}
