import { describe, expect, it, vi } from "vitest";

const mockInvoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke: mockInvoke }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async () => () => {}),
}));

import { api } from "./tauri";

describe("api wrappers", () => {
  it("listCmds calls 'list_cmds' with no args", async () => {
    mockInvoke.mockResolvedValueOnce([]);
    await api.listCmds();
    expect(mockInvoke).toHaveBeenCalledWith("list_cmds");
  });

  it("saveCmd passes the cmd payload", async () => {
    mockInvoke.mockResolvedValueOnce({});
    await api.saveCmd({
      id: "x",
      name: "n",
      cmd: "c",
      sudo: false,
      finish_prompt: false,
      auto_restart: false,
      env: {},
    });
    expect(mockInvoke).toHaveBeenCalledWith(
      "save_cmd",
      expect.objectContaining({
        cmd: expect.objectContaining({ id: "x", name: "n" }),
      }),
    );
  });

  it("deleteCmd passes id", async () => {
    mockInvoke.mockResolvedValueOnce(undefined);
    await api.deleteCmd("xyz");
    expect(mockInvoke).toHaveBeenCalledWith("delete_cmd", { id: "xyz" });
  });
});
