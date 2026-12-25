import { useEffect } from "react";
import { api, events } from "../lib/tauri";
import { useCmdStore } from "./cmds";

export function useBootstrap() {
  const setCmds = useCmdStore((s) => s.setCmds);
  const setFolders = useCmdStore((s) => s.setFolders);
  const appendOutput = useCmdStore((s) => s.appendOutput);
  const setStatus = useCmdStore((s) => s.setStatus);
  const setRowsLimit = useCmdStore((s) => s.setRowsLimit);
  const hydrateRunState = useCmdStore((s) => s.hydrateRunState);

  useEffect(() => {
    let cancelled = false;
    const unlisteners: Promise<() => void>[] = [];

    api.listCmds().then((cmds) => {
      if (!cancelled) setCmds(cmds);
    });
    api.listFolders().then((folders) => {
      if (!cancelled) setFolders(folders);
    });
    api.getSettings().then((s) => {
      if (!cancelled) setRowsLimit(s.output_rows_limit);
    });
    api.getRunState().then(({ running, outputs }) => {
      if (!cancelled) hydrateRunState(running, outputs);
    });

    unlisteners.push(
      events.onOutput((line) => {
        appendOutput(line);
        setStatus(line.cmd_id, "running");
      }),
    );
    unlisteners.push(
      events.onFinished((ev) => {
        setStatus(ev.cmd_id, "stopped");
      }),
    );

    return () => {
      cancelled = true;
      Promise.all(unlisteners).then((fns) => {
        for (const f of fns) f();
      });
    };
  }, [
    setCmds,
    setFolders,
    appendOutput,
    setStatus,
    setRowsLimit,
    hydrateRunState,
  ]);
}
