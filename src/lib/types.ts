export type CmdId = string;

export type RunStatus = "stopped" | "starting" | "running";

export interface Cmd {
  id: CmdId;
  name: string;
  cmd: string;
  cwd?: string | null;
  url?: string | null;
  sudo: boolean;
  finish_prompt: boolean;
  auto_restart: boolean;
  env: Record<string, string>;
  /** Sidebar folder; empty/absent = ungrouped. */
  group?: string | null;
}

/** Returned by folder commands: renames/deletes touch both. */
export interface Layout {
  cmds: Cmd[];
  folders: string[];
}

export interface Settings {
  env_path: string;
  output_rows_limit: number;
  theme: "system" | "light" | "dark";
}

export interface OutputLine {
  id: string;
  cmd_id: CmdId;
  text: string;
  is_stderr: boolean;
}

export interface CmdFinishedEvent {
  cmd_id: CmdId;
  code: number | null;
  error?: string;
}

export interface RunState {
  running: CmdId[];
  outputs: Record<CmdId, OutputLine[]>;
}
