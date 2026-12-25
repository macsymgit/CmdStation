use crate::state::{AppState, Inner, Layout};
use tauri::State;

fn update(
    state: &AppState,
    f: impl FnOnce(&mut Inner) -> Result<(), String>,
) -> Result<Layout, String> {
    let layout = {
        let mut inner = state.inner.lock().unwrap();
        f(&mut inner)?;
        inner.layout()
    };
    state.persist().map_err(|e| e.to_string())?;
    Ok(layout)
}

#[tauri::command]
pub fn list_folders(state: State<'_, AppState>) -> Vec<String> {
    state.inner.lock().unwrap().folders.clone()
}

#[tauri::command]
pub fn set_folders(state: State<'_, AppState>, folders: Vec<String>) -> Result<Layout, String> {
    update(&state, |inner| {
        inner.set_folders(folders);
        Ok(())
    })
}

#[tauri::command]
pub fn rename_folder(
    state: State<'_, AppState>,
    from: String,
    to: String,
) -> Result<Layout, String> {
    update(&state, |inner| inner.rename_folder(&from, &to))
}

#[tauri::command]
pub fn delete_folder(state: State<'_, AppState>, name: String) -> Result<Layout, String> {
    update(&state, |inner| {
        inner.delete_folder(&name);
        Ok(())
    })
}
