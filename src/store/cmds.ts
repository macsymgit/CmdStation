import { create } from "zustand";
import type { Cmd, Layout, OutputLine, RunStatus } from "../lib/types";

interface CmdState {
  cmds: Cmd[];
  outputs: Record<string, OutputLine[]>;
  statuses: Record<string, RunStatus>;
  selectedId: string | null;
  rowsLimit: number;
  /** Sidebar folders in display order (may be empty folders). */
  folders: string[];

  setCmds: (cmds: Cmd[]) => void;
  setFolders: (folders: string[]) => void;
  setLayout: (layout: Layout) => void;
  upsertCmd: (cmd: Cmd) => void;
  removeCmd: (id: string) => void;
  reorder: (ids: string[]) => void;
  setSelected: (id: string | null) => void;

  appendOutput: (line: OutputLine) => void;
  clearOutput: (cmdId: string) => void;
  setStatus: (cmdId: string, status: RunStatus) => void;
  setRowsLimit: (n: number) => void;
  hydrateRunState: (
    running: string[],
    outputs: Record<string, OutputLine[]>,
  ) => void;
}

export const useCmdStore = create<CmdState>((set) => ({
  cmds: [],
  outputs: {},
  statuses: {},
  selectedId: null,
  rowsLimit: 500,
  folders: [],

  setCmds: (cmds) => set({ cmds }),
  setFolders: (folders) => set({ folders }),
  setLayout: ({ cmds, folders }) => set({ cmds, folders }),
  upsertCmd: (cmd) =>
    set((s) => {
      const i = s.cmds.findIndex((c) => c.id === cmd.id);
      if (i >= 0) {
        const next = s.cmds.slice();
        next[i] = cmd;
        return { cmds: next };
      }
      return { cmds: [...s.cmds, cmd] };
    }),
  removeCmd: (id) =>
    set((s) => ({
      cmds: s.cmds.filter((c) => c.id !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
    })),
  reorder: (ids) =>
    set((s) => {
      const byId = new Map(s.cmds.map((c) => [c.id, c]));
      return {
        cmds: ids.flatMap((id) => {
          const cmd = byId.get(id);
          return cmd ? [cmd] : [];
        }),
      };
    }),
  setSelected: (id) => set({ selectedId: id }),

  appendOutput: (line) =>
    set((s) => {
      const next = [...(s.outputs[line.cmd_id] ?? []), line];
      if (next.length > s.rowsLimit) next.splice(0, next.length - s.rowsLimit);
      return { outputs: { ...s.outputs, [line.cmd_id]: next } };
    }),
  clearOutput: (cmdId) =>
    set((s) => ({ outputs: { ...s.outputs, [cmdId]: [] } })),
  setStatus: (cmdId, status) =>
    set((s) => ({ statuses: { ...s.statuses, [cmdId]: status } })),
  setRowsLimit: (n) => set({ rowsLimit: n }),
  hydrateRunState: (running, outputs) =>
    set((s) => ({
      outputs: { ...s.outputs, ...outputs },
      statuses: {
        ...s.statuses,
        ...Object.fromEntries(running.map((id) => [id, "running" as const])),
      },
    })),
}));
