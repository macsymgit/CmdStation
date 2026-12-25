mod output_buffer;

#[cfg(unix)]
mod pty_runner;
mod win_runner;

pub use output_buffer::{OutputBuffer, OutputLine};

use crate::model::Cmd;
use async_trait::async_trait;
use std::sync::Arc;
use tokio::sync::mpsc;

pub enum RunnerEvent {
    Output { text: String, is_stderr: bool },
    Finished { code: Option<i32> },
}

#[async_trait]
pub trait ProcessRunner: Send + Sync {
    async fn spawn(
        &self,
        cmd: &Cmd,
        env_path: &str,
        password: Option<String>,
    ) -> Result<RunningProcess, String>;
}

pub struct RunningProcess {
    pub events: mpsc::UnboundedReceiver<RunnerEvent>,
    pub kill: Box<dyn FnOnce() + Send>,
}

pub fn runner() -> Arc<dyn ProcessRunner> {
    #[cfg(unix)]
    {
        Arc::new(pty_runner::PtyRunner::new())
    }
    #[cfg(not(unix))]
    {
        Arc::new(win_runner::WinRunner::new())
    }
}
