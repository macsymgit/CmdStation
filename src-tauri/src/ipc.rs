use crate::model::CmdId;
use crate::runner::OutputLine;
use serde::Serialize;
use tauri::{AppHandle, Emitter};

#[derive(Serialize, Clone)]
pub struct CmdFinishedPayload {
    pub cmd_id: CmdId,
    pub code: Option<i32>,
    pub manually_stopped: bool,
}

pub fn emit_output(app: &AppHandle, line: OutputLine) {
    let _ = app.emit("cmd-output", line);
}

pub fn emit_finished(app: &AppHandle, cmd_id: CmdId, code: Option<i32>, manually_stopped: bool) {
    let _ = app.emit(
        "cmd-finished",
        CmdFinishedPayload {
            cmd_id,
            code,
            manually_stopped,
        },
    );
}
