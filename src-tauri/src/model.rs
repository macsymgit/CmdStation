use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

pub type CmdId = String;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum RunStatus {
    Stopped,
    Starting,
    Running,
}

impl Default for RunStatus {
    fn default() -> Self {
        RunStatus::Stopped
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Cmd {
    pub id: CmdId,
    pub name: String,
    pub cmd: String,
    #[serde(default)]
    pub cwd: Option<String>,
    #[serde(default)]
    pub url: Option<String>,
    #[serde(default)]
    pub sudo: bool,
    #[serde(default)]
    pub finish_prompt: bool,
    #[serde(default)]
    pub auto_restart: bool,
    #[serde(default)]
    pub env: HashMap<String, String>,
    /// Folder the command is shown under in the sidebar; `None` = ungrouped.
    #[serde(default)]
    pub group: Option<String>,
    #[serde(skip)]
    pub run_status: RunStatus,
}

impl Cmd {
    #[allow(dead_code)]
    pub fn new(name: String, cmd: String) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            name,
            cmd,
            cwd: None,
            url: None,
            sudo: false,
            finish_prompt: false,
            auto_restart: false,
            env: HashMap::new(),
            group: None,
            run_status: RunStatus::Stopped,
        }
    }

    /// Blank/whitespace-only `cwd`/`url` (e.g. from an untouched form field)
    /// must become `None`, not `Some("")` — passing an empty string as a
    /// process working directory fails to spawn on both Windows and Unix.
    pub fn normalize(&mut self) {
        if self.cwd.as_deref().is_some_and(|s| s.trim().is_empty()) {
            self.cwd = None;
        }
        if self.url.as_deref().is_some_and(|s| s.trim().is_empty()) {
            self.url = None;
        }
        self.group = self
            .group
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Settings {
    #[serde(default)]
    pub env_path: String,
    #[serde(default = "default_output_rows")]
    pub output_rows_limit: usize,
    #[serde(default = "default_theme")]
    pub theme: String,
}

fn default_output_rows() -> usize {
    500
}
fn default_theme() -> String {
    "system".to_string()
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            env_path: String::new(),
            output_rows_limit: default_output_rows(),
            theme: default_theme(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PersistedState {
    #[serde(default)]
    pub cmds: Vec<Cmd>,
    #[serde(default)]
    pub settings: Settings,
    /// Sidebar folders in display order. May include empty folders; every
    /// `Cmd::group` is kept in here (see `Inner::normalize_folders`).
    #[serde(default)]
    pub folders: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cmd_new_assigns_unique_ids() {
        let a = Cmd::new("a".into(), "echo a".into());
        let b = Cmd::new("b".into(), "echo b".into());
        assert_ne!(a.id, b.id);
    }

    #[test]
    fn persisted_state_round_trips_through_json() {
        let mut state = PersistedState::default();
        state.cmds.push(Cmd::new("dev".into(), "npm run dev".into()));
        state.settings.env_path = "/opt/homebrew/bin".into();

        let json = serde_json::to_string(&state).unwrap();
        let parsed: PersistedState = serde_json::from_str(&json).unwrap();
        assert_eq!(state.cmds, parsed.cmds);
        assert_eq!(state.settings, parsed.settings);
    }

    #[test]
    fn settings_uses_defaults_for_missing_fields() {
        let json = "{}";
        let s: Settings = serde_json::from_str(json).unwrap();
        assert_eq!(s.output_rows_limit, 500);
        assert_eq!(s.theme, "system");
    }

    #[test]
    fn normalize_blanks_empty_and_whitespace_cwd_and_url() {
        let mut cmd = Cmd::new("a".into(), "echo a".into());
        cmd.cwd = Some("".into());
        cmd.url = Some("   ".into());
        cmd.normalize();
        assert_eq!(cmd.cwd, None);
        assert_eq!(cmd.url, None);
    }

    #[test]
    fn cmd_without_group_field_still_loads() {
        let json = r#"{"id":"x","name":"a","cmd":"echo a"}"#;
        let cmd: Cmd = serde_json::from_str(json).unwrap();
        assert_eq!(cmd.group, None);
    }

    #[test]
    fn normalize_trims_group_and_blanks_empty() {
        let mut cmd = Cmd::new("a".into(), "echo a".into());
        cmd.group = Some("  Web  ".into());
        cmd.normalize();
        assert_eq!(cmd.group, Some("Web".into()));
        cmd.group = Some("   ".into());
        cmd.normalize();
        assert_eq!(cmd.group, None);
    }

    #[test]
    fn normalize_keeps_non_empty_cwd_and_url() {
        let mut cmd = Cmd::new("a".into(), "echo a".into());
        cmd.cwd = Some("/tmp".into());
        cmd.url = Some("http://localhost:3000".into());
        cmd.normalize();
        assert_eq!(cmd.cwd, Some("/tmp".into()));
        assert_eq!(cmd.url, Some("http://localhost:3000".into()));
    }
}
