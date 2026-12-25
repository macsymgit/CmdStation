use super::{ProcessRunner, RunnerEvent, RunningProcess};
use crate::model::Cmd;
use async_trait::async_trait;
use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};
use tokio::sync::mpsc;

pub struct PtyRunner;

impl PtyRunner {
    pub fn new() -> Self {
        Self
    }
}

/// Detect an actual sudo password prompt rather than any output that merely
/// mentions the word "password" (e.g. a server logging "DATABASE_PASSWORD").
fn is_sudo_prompt(chunk: &str) -> bool {
    let lower = chunk.to_ascii_lowercase();
    lower.contains("[sudo]")
        || lower.contains("password for ")
        || lower.trim_end().ends_with("password:")
}

#[async_trait]
impl ProcessRunner for PtyRunner {
    async fn spawn(
        &self,
        cmd: &Cmd,
        env_path: &str,
        password: Option<String>,
    ) -> Result<RunningProcess, String> {
        if cmd.cmd.trim().is_empty() {
            return Err("empty command".into());
        }
        // Run through a shell so operators like `&&`, `|`, `$VAR` and globs behave
        // the same as the Windows runner (which uses `cmd /c`). For sudo, prefix
        // the line so the password prompt still surfaces on the PTY.
        let command_line = if cmd.sudo {
            format!("sudo {}", cmd.cmd)
        } else {
            cmd.cmd.clone()
        };

        let pty_system = native_pty_system();
        let pair = pty_system
            .openpty(PtySize {
                rows: 30,
                cols: 120,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| e.to_string())?;

        let mut builder = CommandBuilder::new("/bin/sh");
        builder.arg("-c");
        builder.arg(&command_line);
        if let Some(cwd) = &cmd.cwd {
            builder.cwd(cwd);
        } else if let Some(home) = dirs::home_dir() {
            builder.cwd(home);
        }

        let path = std::env::var("PATH").unwrap_or_default();
        let augmented = format!(
            "{}:/usr/local/bin:/usr/local/sbin{}",
            path,
            if env_path.is_empty() {
                String::new()
            } else {
                format!(":{}", env_path)
            }
        );
        builder.env("PATH", augmented);
        for (k, v) in &cmd.env {
            builder.env(k, v);
        }

        let mut child = pair.slave.spawn_command(builder).map_err(|e| e.to_string())?;
        drop(pair.slave);

        let child_pid = child.process_id();
        let mut killer_for_password = child.clone_killer();
        let mut killer_for_stop = child.clone_killer();

        let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
        let writer = Arc::new(Mutex::new(
            pair.master.take_writer().map_err(|e| e.to_string())?,
        ));

        let (tx, rx) = mpsc::unbounded_channel::<RunnerEvent>();
        let tx_read = tx.clone();
        let writer_for_password = writer.clone();
        let is_sudo = cmd.sudo;

        // A single thread drains the PTY to EOF and only then reaps the child and
        // emits `Finished`. This guarantees every output line is sent before the
        // consumer sees the process finish (avoids dropping trailing output).
        std::thread::spawn(move || {
            let mut buf = [0u8; 4096];
            let mut carry = String::new();
            let mut password_sent = false;
            loop {
                match reader.read(&mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        let chunk = String::from_utf8_lossy(&buf[..n]).to_string();

                        if is_sudo && chunk.to_ascii_lowercase().contains("sorry, try again") {
                            let _ = tx_read.send(RunnerEvent::Output {
                                text: "Password is incorrect.".into(),
                                is_stderr: true,
                            });
                            let _ = killer_for_password.kill();
                            break;
                        }
                        if !password_sent {
                            if let Some(pw) = &password {
                                if is_sudo_prompt(&chunk) {
                                    let mut w = writer_for_password.lock().unwrap();
                                    let _ = write!(w, "{}\r", pw);
                                    password_sent = true;
                                    continue;
                                }
                            }
                        }

                        carry.push_str(&chunk);
                        while let Some(pos) = carry.find(['\n', '\r']) {
                            let mut line: String = carry.drain(..=pos).collect();
                            line.pop();
                            if !line.is_empty() {
                                let _ = tx_read.send(RunnerEvent::Output {
                                    text: line,
                                    is_stderr: false,
                                });
                            }
                        }
                    }
                }
            }
            if !carry.is_empty() {
                let _ = tx_read.send(RunnerEvent::Output {
                    text: carry,
                    is_stderr: false,
                });
            }

            let code = child
                .wait()
                .ok()
                .and_then(|s| s.exit_code().try_into().ok());
            let _ = tx_read.send(RunnerEvent::Finished { code });
        });

        let master = pair.master;
        let killer: Box<dyn FnOnce() + Send> = Box::new(move || {
            if let Some(pid) = child_pid {
                unsafe {
                    libc::killpg(pid as i32, libc::SIGKILL);
                }
            }
            let _ = killer_for_stop.kill();
            drop(master);
        });

        Ok(RunningProcess {
            events: rx,
            kill: killer,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn is_sudo_prompt_matches_real_prompts() {
        assert!(is_sudo_prompt("[sudo] password for alice: "));
        assert!(is_sudo_prompt("Password:"));
        assert!(is_sudo_prompt("password for alice:"));
    }

    #[test]
    fn is_sudo_prompt_ignores_incidental_mentions() {
        assert!(!is_sudo_prompt("DATABASE_PASSWORD=secret"));
        assert!(!is_sudo_prompt("Set your password at /settings"));
        assert!(!is_sudo_prompt("server listening on :3000"));
    }
}
