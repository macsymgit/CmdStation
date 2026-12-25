import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const listenCalls: Array<{
  event: string;
  cb: (e: { payload: unknown }) => void;
}> = [];

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async (cmd: string) => {
    if (cmd === "list_cmds")
      return [
        {
          id: "a",
          name: "a",
          cmd: "echo",
          sudo: false,
          finish_prompt: false,
          auto_restart: false,
          env: {},
        },
      ];
    if (cmd === "list_folders") return ["Web"];
    if (cmd === "get_run_state") return { running: ["a"], outputs: {} };
    if (cmd === "get_settings")
      return { env_path: "", output_rows_limit: 500, theme: "system" };
    return undefined;
  }),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(
    async (event: string, cb: (e: { payload: unknown }) => void) => {
      listenCalls.push({ event, cb });
      return () => {};
    },
  ),
}));

import { useBootstrap } from "./bootstrap";
import { useCmdStore } from "./cmds";

describe("useBootstrap", () => {
  beforeEach(() => {
    listenCalls.length = 0;
    useCmdStore.setState({
      cmds: [],
      outputs: {},
      statuses: {},
      selectedId: null,
      rowsLimit: 500,
    });
  });

  it("loads cmds and wires event listeners", async () => {
    renderHook(() => useBootstrap());
    await waitFor(() => {
      expect(useCmdStore.getState().cmds).toHaveLength(1);
      expect(useCmdStore.getState().folders).toEqual(["Web"]);
    });
    expect(listenCalls.map((c) => c.event).sort()).toEqual([
      "cmd-finished",
      "cmd-output",
    ]);
  });

  it("routes cmd-output into the store", async () => {
    renderHook(() => useBootstrap());
    await waitFor(() => listenCalls.length >= 2);
    const outputListener = listenCalls.find((c) => c.event === "cmd-output");
    if (!outputListener) throw new Error("cmd-output listener not registered");
    const outCb = outputListener.cb;
    outCb({ payload: { id: "1", cmd_id: "a", text: "hi", is_stderr: false } });
    expect(useCmdStore.getState().outputs.a).toHaveLength(1);
  });

  it("hydrates running statuses from get_run_state", async () => {
    renderHook(() => useBootstrap());
    await waitFor(() => {
      expect(useCmdStore.getState().statuses.a).toBe("running");
    });
  });
});
