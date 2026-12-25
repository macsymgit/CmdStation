import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  Cmd,
  CmdFinishedEvent,
  Layout,
  OutputLine,
  RunState,
  Settings,
} from "./types";

export const api = {
  listCmds: () => invoke<Cmd[]>("list_cmds"),
  saveCmd: (cmd: Cmd) => invoke<Cmd>("save_cmd", { cmd }),
  deleteCmd: (id: string) => invoke<void>("delete_cmd", { id }),
  reorderCmds: (ids: string[]) => invoke<void>("reorder_cmds", { ids }),
  listFolders: () => invoke<string[]>("list_folders"),
  setFolders: (folders: string[]) => invoke<Layout>("set_folders", { folders }),
  renameFolder: (from: string, to: string) =>
    invoke<Layout>("rename_folder", { from, to }),
  deleteFolder: (name: string) => invoke<Layout>("delete_folder", { name }),
  runCmd: (id: string, password?: string) =>
    invoke<void>("run_cmd", { id, password }),
  stopCmd: (id: string) => invoke<void>("stop_cmd", { id }),
  clearOutput: (id: string) => invoke<void>("clear_output", { id }),
  getRunState: () => invoke<RunState>("get_run_state"),
  getSettings: () => invoke<Settings>("get_settings"),
  saveSettings: (settings: Settings) =>
    invoke<void>("save_settings", { settings }),
};

export const events = {
  onOutput: (handler: (line: OutputLine) => void): Promise<UnlistenFn> =>
    listen<OutputLine>("cmd-output", (e) => handler(e.payload)),
  onFinished: (handler: (ev: CmdFinishedEvent) => void): Promise<UnlistenFn> =>
    listen<CmdFinishedEvent>("cmd-finished", (e) => handler(e.payload)),
};
