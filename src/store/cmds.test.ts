import { beforeEach, describe, expect, it } from "vitest";
import type { Cmd, OutputLine } from "../lib/types";
import { useCmdStore } from "./cmds";

const makeCmd = (id: string, name = id): Cmd => ({
  id,
  name,
  cmd: `echo ${name}`,
  sudo: false,
  finish_prompt: false,
  auto_restart: false,
  env: {},
});

describe("useCmdStore", () => {
  beforeEach(() =>
    useCmdStore.setState({
      cmds: [],
      outputs: {},
      statuses: {},
      selectedId: null,
      rowsLimit: 500,
    }),
  );

  it("setCmds replaces list", () => {
    useCmdStore.getState().setCmds([makeCmd("a"), makeCmd("b")]);
    expect(useCmdStore.getState().cmds).toHaveLength(2);
  });

  it("appendOutput appends in order", () => {
    const lines: OutputLine[] = [
      { id: "1", cmd_id: "a", text: "x", is_stderr: false },
      { id: "2", cmd_id: "a", text: "y", is_stderr: false },
    ];
    const store = useCmdStore.getState();
    store.appendOutput(lines[0]);
    store.appendOutput(lines[1]);
    expect(useCmdStore.getState().outputs.a).toEqual(lines);
  });

  it("appendOutput drops oldest lines beyond rowsLimit", () => {
    useCmdStore.setState({ rowsLimit: 3 });
    const store = useCmdStore.getState();
    for (let i = 0; i < 5; i++) {
      store.appendOutput({
        id: String(i),
        cmd_id: "a",
        text: `l${i}`,
        is_stderr: false,
      });
    }
    const lines = useCmdStore.getState().outputs.a;
    expect(lines).toHaveLength(3);
    expect(lines[0].text).toBe("l2");
  });

  it("setStatus updates per-cmd run state", () => {
    useCmdStore.getState().setStatus("a", "running");
    expect(useCmdStore.getState().statuses.a).toBe("running");
  });

  it("hydrateRunState restores statuses and buffered output", () => {
    useCmdStore.getState().hydrateRunState(["a"], {
      a: [{ id: "1", cmd_id: "a", text: "x", is_stderr: false }],
    });
    expect(useCmdStore.getState().statuses.a).toBe("running");
    expect(useCmdStore.getState().outputs.a).toHaveLength(1);
  });
});
