use crate::ipc;
use crate::model::{Cmd, CmdId, RunStatus};
use crate::runner::{runner, OutputBuffer, OutputLine, RunnerEvent};
use crate::state::{AppState, Buffers, Inner, RunningHandles};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, State};
use tokio::sync::mpsc;

/// The user-configurable output buffer limit must keep at least one line.
fn clamp_output_limit(limit: usize) -> usize {
    limit.max(1)
}

#[derive(Serialize)]
pub struct RunState {
    running: Vec<CmdId>,
    outputs: HashMap<CmdId, Vec<OutputLine>>,
}

fn run_event_loop(
    events: mpsc::UnboundedReceiver<RunnerEvent>,
    cmd: Cmd,
    app: AppHandle,
    running: Arc<Mutex<RunningHandles>>,
    buffers: Arc<Mutex<Buffers>>,
    inner: Arc<Mutex<Inner>>,
    output_limit: usize,
    restart_depth: u8,
) {
    let id = cmd.id.clone();
    let finish_prompt = cmd.finish_prompt;
    let auto_restart = cmd.auto_restart;
    let cmd_name = cmd.name.clone();

    tokio::spawn(async move {
        let mut events = events;
        while let Some(event) = events.recv().await {
            match event {
                RunnerEvent::Output { text, is_stderr } => {
                    let line = {
                        let mut bufs = buffers.lock().unwrap();
                        let buf = bufs
                            .by_cmd
                            .entry(id.clone())
                            .or_insert_with(|| OutputBuffer::new(output_limit));
                        buf.push(&id, text, is_stderr)
                    };
                    ipc::emit_output(&app, line);
                }
                RunnerEvent::Finished { code } => {
                    let manually_stopped = {
                        let mut r = running.lock().unwrap();
                        r.killers.remove(&id);
                        r.manually_stopped.remove(&id)
                    };
                    {
                        let mut g = inner.lock().unwrap();
                        if let Some(c) = g.cmds.iter_mut().find(|c| c.id == id) {
                            c.run_status = RunStatus::Stopped;
                        }
                    }
                    if finish_prompt && !manually_stopped {
                        use tauri_plugin_notification::NotificationExt;
                        let body = format!(
                            "{} {}",
                            cmd_name,
                            if code.unwrap_or(0) == 0 { "finished" } else { "failed" }
                        );
                        let _ = app
                            .notification()
                            .builder()
                            .title("CmdStation")
                            .body(body)
                            .show();
                    }
                    ipc::emit_finished(&app, id.clone(), code, manually_stopped);

                    // Auto-restart: only on crash (non-zero exit), not on manual stop, max 1
                    // nested level. Sudo commands are excluded — the password is only ever
                    // held for the single run the user typed it in for (see README's "Backup,
                    // migrate & restore" notes), so a silent restart would have nothing to feed
                    // the sudo prompt and would hang forever waiting for input on a PTY no one
                    // is watching.
                    if auto_restart
                        && !manually_stopped
                        && !matches!(code, Some(0))
                        && restart_depth == 0
                        && !cmd.sudo
                    {
                        let app2 = app.clone();
                        let running2 = running.clone();
                        let buffers2 = buffers.clone();
                        let inner2 = inner.clone();
                        let id2 = id.clone();
                        tokio::spawn(async move {
                            tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                            // Guard: don't restart if already running or manually stopped
                            {
                                let r = running2.lock().unwrap();
                                if r.killers.contains_key(&id2)
                                    || r.manually_stopped.contains(&id2)
                                {
                                    return;
                                }
                            }
                            let (fresh_cmd, env_path, output_limit) = {
                                let g = inner2.lock().unwrap();
                                let c = g.cmds.iter().find(|c| c.id == id2).cloned();
                                (
                                    c,
                                    g.settings.env_path.clone(),
                                    clamp_output_limit(g.settings.output_rows_limit),
                                )
                            };
                            let Some(fresh_cmd) = fresh_cmd else { return };
                            if !fresh_cmd.auto_restart || fresh_cmd.sudo { return; }

                            // Recreate the buffer so a changed limit takes effect.
                            buffers2
                                .lock()
                                .unwrap()
                                .by_cmd
                                .insert(id2.clone(), OutputBuffer::new(output_limit));
                            {
                                let mut g = inner2.lock().unwrap();
                                if let Some(c) = g.cmds.iter_mut().find(|c| c.id == id2) {
                                    c.run_status = RunStatus::Running;
                                }
                            }
                            running2.lock().unwrap().manually_stopped.remove(&id2);

                            let r = runner();
                            match r.spawn(&fresh_cmd, &env_path, None).await {
                                Ok(proc) => {
                                    let kill_fn = proc.kill;
                                    running2
                                        .lock()
                                        .unwrap()
                                        .killers
                                        .insert(id2.clone(), kill_fn);
                                    run_event_loop(
                                        proc.events,
                                        fresh_cmd,
                                        app2,
                                        running2,
                                        buffers2,
                                        inner2,
                                        output_limit,
                                        1,
                                    );
                                }
                                Err(_) => {
                                    ipc::emit_finished(&app2, id2, None, false);
                                }
                            }
                        });
                    }
                    break;
                }
            }
        }
    });
}

#[tauri::command]
pub async fn run_cmd(
    id: CmdId,
    password: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let cmd = state
        .cmd_by_id(&id)
        .ok_or_else(|| format!("cmd {} not found", id))?;

    {
        let mut running = state.running.lock().unwrap();
        if running.killers.contains_key(&id) {
            return Err(format!("cmd {} is already running", id));
        }
        running.manually_stopped.remove(&id);
    }

    let output_limit = clamp_output_limit(state.inner.lock().unwrap().settings.output_rows_limit);

    {
        // Recreate the buffer so the current line limit takes effect and any
        // previous output is cleared.
        let mut buffers = state.buffers.lock().unwrap();
        buffers
            .by_cmd
            .insert(id.clone(), OutputBuffer::new(output_limit));
    }

    {
        let mut inner = state.inner.lock().unwrap();
        if let Some(c) = inner.cmds.iter_mut().find(|c| c.id == id) {
            c.run_status = RunStatus::Running;
        }
    }

    // Only hand a password to the runner for sudo commands. Otherwise a password
    // typed for one command could be injected into the stdin of any unrelated process.
    let effective_password = if cmd.sudo { password } else { None };
    let env_path = state.inner.lock().unwrap().settings.env_path.clone();

    let r = runner();
    let proc = r
        .spawn(&cmd, &env_path, effective_password)
        .await
        .map_err(|e| e.to_string())?;

    let kill_fn = proc.kill;
    state
        .running
        .lock()
        .unwrap()
        .killers
        .insert(id.clone(), kill_fn);

    run_event_loop(
        proc.events,
        cmd,
        app,
        state.running.clone(),
        state.buffers.clone(),
        state.inner.clone(),
        output_limit,
        0,
    );

    Ok(())
}

#[tauri::command]
pub async fn stop_cmd(id: CmdId, state: State<'_, AppState>) -> Result<(), String> {
    let killer = {
        let mut running = state.running.lock().unwrap();
        let k = running
            .killers
            .remove(&id)
            .ok_or_else(|| format!("cmd {} is not running", id))?;
        running.manually_stopped.insert(id.clone());
        k
    };
    killer();
    Ok(())
}

#[tauri::command]
pub async fn clear_output(id: CmdId, state: State<'_, AppState>) -> Result<(), String> {
    let mut buffers = state.buffers.lock().unwrap();
    if let Some(buf) = buffers.by_cmd.get_mut(&id) {
        buf.clear();
    }
    Ok(())
}

#[tauri::command]
pub async fn get_run_state(state: State<'_, AppState>) -> Result<RunState, String> {
    let running_guard = state.running.lock().unwrap();
    let buffers_guard = state.buffers.lock().unwrap();
    let running: Vec<CmdId> = running_guard.killers.keys().cloned().collect();
    let outputs: HashMap<CmdId, Vec<OutputLine>> = running
        .iter()
        .filter_map(|id| buffers_guard.by_cmd.get(id).map(|b| (id.clone(), b.lines())))
        .collect();
    Ok(RunState { running, outputs })
}
