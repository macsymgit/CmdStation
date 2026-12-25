use super::{ProcessRunner, RunnerEvent, RunningProcess};
use crate::model::Cmd;
use async_trait::async_trait;
use std::process::Stdio;
use tokio::io::AsyncReadExt;
use tokio::process::Command;
use tokio::sync::mpsc;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

/// Suppresses the console window `cmd.exe` (and `taskkill`) would otherwise
/// flash open, since this app runs with `windows_subsystem = "windows"` and
/// has no console of its own to attach the child to.
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

pub struct WinRunner;

impl WinRunner {
    pub fn new() -> Self {
        Self
    }
}

/// Reads a stream to EOF, decoding each chunk with `from_utf8_lossy` rather
/// than requiring valid UTF-8 per line — a strict decode (as
/// `AsyncBufReadExt::lines` does) would silently end the loop and drop all
/// remaining output the first time a child writes a non-UTF-8 byte (e.g. an
/// OEM-codepage tool).
async fn read_lines_lossy<R: tokio::io::AsyncRead + Unpin>(
    mut reader: R,
    tx: mpsc::UnboundedSender<RunnerEvent>,
    is_stderr: bool,
) {
    let mut buf = [0u8; 4096];
    let mut carry = String::new();
    loop {
        match reader.read(&mut buf).await {
            Ok(0) | Err(_) => break,
            Ok(n) => {
                carry.push_str(&String::from_utf8_lossy(&buf[..n]));
                while let Some(pos) = carry.find('\n') {
                    let mut line: String = carry.drain(..=pos).collect();
                    if line.ends_with('\n') {
                        line.pop();
                    }
                    if line.ends_with('\r') {
                        line.pop();
                    }
                    let _ = tx.send(RunnerEvent::Output { text: line, is_stderr });
                }
            }
        }
    }
    if !carry.is_empty() {
        let _ = tx.send(RunnerEvent::Output { text: carry, is_stderr });
    }
}

#[async_trait]
impl ProcessRunner for WinRunner {
    async fn spawn(
        &self,
        cmd: &Cmd,
        env_path: &str,
        _password: Option<String>,
    ) -> Result<RunningProcess, String> {
        let mut command = Command::new("cmd");
        command.arg("/s").arg("/c").arg(&cmd.cmd);
        #[cfg(windows)]
        command.creation_flags(CREATE_NO_WINDOW);

        if let Some(cwd) = &cmd.cwd {
            command.current_dir(cwd);
        } else if let Some(home) = dirs::home_dir() {
            command.current_dir(home);
        }

        let path = std::env::var("Path").unwrap_or_default();
        let augmented = if env_path.is_empty() {
            path
        } else {
            format!("{};{}", path, env_path)
        };
        command.env("Path", augmented);
        for (k, v) in &cmd.env {
            command.env(k, v);
        }

        command
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .stdin(Stdio::null());

        let mut child = command.spawn().map_err(|e| e.to_string())?;
        let stdout = child.stdout.take().ok_or("no stdout")?;
        let stderr = child.stderr.take().ok_or("no stderr")?;
        let pid = child.id();

        let (tx, rx) = mpsc::unbounded_channel::<RunnerEvent>();

        let tx_stdout = tx.clone();
        let stdout_task = tokio::spawn(read_lines_lossy(stdout, tx_stdout, false));

        let tx_stderr = tx.clone();
        let stderr_task = tokio::spawn(read_lines_lossy(stderr, tx_stderr, true));

        let tx_wait = tx.clone();
        tokio::spawn(async move {
            let status = child.wait().await.ok();
            // Drain both output streams to EOF before signalling completion so no
            // trailing output is lost to the `Finished` event arriving first.
            let _ = stdout_task.await;
            let _ = stderr_task.await;
            let _ = tx_wait.send(RunnerEvent::Finished {
                code: status.and_then(|s| s.code()),
            });
        });

        let killer: Box<dyn FnOnce() + Send> = Box::new(move || {
            if let Some(pid) = pid {
                let mut taskkill = std::process::Command::new("taskkill");
                taskkill.args(["/PID", &pid.to_string(), "/T", "/F"]);
                #[cfg(windows)]
                taskkill.creation_flags(CREATE_NO_WINDOW);
                let _ = taskkill.output();
            }
        });

        Ok(RunningProcess {
            events: rx,
            kill: killer,
        })
    }
}

#[cfg(test)]
#[cfg(windows)]
mod tests {
    use super::*;
    use crate::model::Cmd;

    fn cmd(line: &str) -> Cmd {
        Cmd::new("t".into(), line.into())
    }

    #[tokio::test]
    async fn read_lines_lossy_survives_invalid_utf8_without_dropping_later_lines() {
        // 0xFF is never valid UTF-8 on its own. A strict line-by-line UTF-8
        // decode (`AsyncBufReadExt::lines`) errors out on it and the caller's
        // loop then silently stops reading — losing every line after it. The
        // lossy reader must keep going and still emit the trailing "line3".
        let data: &[u8] = b"line1\nli\xFFne2\nline3\n";
        let (tx, mut rx) = mpsc::unbounded_channel::<RunnerEvent>();
        read_lines_lossy(data, tx, false).await;

        let mut lines = Vec::new();
        while let Ok(ev) = rx.try_recv() {
            if let RunnerEvent::Output { text, .. } = ev {
                lines.push(text);
            }
        }
        assert_eq!(lines[0], "line1");
        assert!(lines[2].contains("line3"), "expected line3 to survive, got {:?}", lines);
    }

    #[tokio::test]
    async fn echo_emits_output() {
        let runner = WinRunner::new();
        let mut proc = runner.spawn(&cmd("echo hello-win"), "", None).await.unwrap();
        let mut seen = false;
        while let Some(ev) = proc.events.recv().await {
            match ev {
                RunnerEvent::Output { text, .. } if text.contains("hello-win") => seen = true,
                RunnerEvent::Finished { .. } => break,
                _ => {}
            }
        }
        assert!(seen);
    }

    #[tokio::test]
    async fn exit_code_propagates() {
        let runner = WinRunner::new();
        let mut proc = runner.spawn(&cmd("exit 3"), "", None).await.unwrap();
        let mut code = None;
        while let Some(ev) = proc.events.recv().await {
            if let RunnerEvent::Finished { code: c } = ev {
                code = c;
                break;
            }
        }
        assert_eq!(code, Some(3));
    }

    #[tokio::test]
    async fn kill_terminates_long_running_process() {
        let runner = WinRunner::new();
        let proc = runner.spawn(&cmd("ping -t 127.0.0.1"), "", None).await.unwrap();
        let RunningProcess { mut events, kill } = proc;
        kill();
        let finished =
            tokio::time::timeout(std::time::Duration::from_secs(5), async {
                while let Some(ev) = events.recv().await {
                    if let RunnerEvent::Finished { .. } = ev {
                        return true;
                    }
                }
                false
            })
            .await;
        assert_eq!(finished, Ok(true));
    }
}
