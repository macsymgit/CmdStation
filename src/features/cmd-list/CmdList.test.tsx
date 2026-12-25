import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async () => () => {}),
}));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));

import { useCmdStore } from "../../store/cmds";
import { CmdList, groupCmds, planDrop } from "./CmdList";

describe("CmdList", () => {
  beforeEach(() => {
    invoke.mockReset();
    localStorage.clear();
    useCmdStore.setState({
      cmds: [
        {
          id: "a",
          name: "Alpha",
          cmd: "echo a",
          sudo: false,
          finish_prompt: false,
          auto_restart: false,
          env: {},
        },
        {
          id: "b",
          name: "Beta",
          cmd: "echo b",
          url: "http://localhost:3000",
          sudo: false,
          finish_prompt: false,
          auto_restart: false,
          env: {},
        },
      ],
      outputs: {},
      statuses: { a: "stopped", b: "running" },
      selectedId: null,
      folders: [],
    });
  });

  it("renders all commands", () => {
    render(<CmdList />);
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();
  });

  it("clicking run invokes run_cmd", () => {
    invoke.mockResolvedValue(undefined);
    render(<CmdList />);
    const runBtn = screen.getAllByLabelText("run")[0];
    fireEvent.click(runBtn);
    expect(invoke).toHaveBeenCalledWith("run_cmd", {
      id: "a",
      password: undefined,
    });
  });

  it("clicking run or stop switches the console to that cmd", () => {
    invoke.mockResolvedValue(undefined);
    render(<CmdList />);
    fireEvent.click(screen.getAllByLabelText("run")[0]);
    expect(useCmdStore.getState().selectedId).toBe("a");
    fireEvent.click(
      within(screen.getByTestId("cmd-item-b")).getByLabelText("stop"),
    );
    expect(useCmdStore.getState().selectedId).toBe("b");
  });

  it("clicking edit or delete switches the console to that cmd", () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<CmdList />);
    fireEvent.click(screen.getAllByLabelText("edit")[1]);
    expect(useCmdStore.getState().selectedId).toBe("b");
    fireEvent.click(screen.getAllByLabelText("delete")[0]);
    expect(useCmdStore.getState().selectedId).toBe("a");
  });

  it("clicking stop invokes stop_cmd on a running cmd", () => {
    invoke.mockResolvedValue(undefined);
    render(<CmdList />);
    const stopBtn = screen.getByLabelText("stop");
    fireEvent.click(stopBtn);
    expect(invoke).toHaveBeenCalledWith("stop_cmd", { id: "b" });
  });

  it("status dot reflects running state", () => {
    render(<CmdList />);
    expect(screen.getByTestId("status-a").className).toMatch(/bg-neutral-400/);
    expect(screen.getByTestId("status-b").className).toMatch(/bg-green-500/);
  });

  it("renders a port link for cmds with a url", () => {
    render(<CmdList />);
    expect(screen.getByLabelText("open url")).toHaveTextContent(":3000");
  });

  it("pressing Enter on a row selects it", () => {
    render(<CmdList />);
    const row = screen.getByTestId("cmd-item-a");
    fireEvent.keyDown(row, { key: "Enter" });
    expect(useCmdStore.getState().selectedId).toBe("a");
  });

  it("pressing Enter on a nested action button does not select the row", () => {
    render(<CmdList />);
    const runBtn = screen.getAllByLabelText("run")[0];
    fireEvent.keyDown(runBtn, { key: "Enter" });
    expect(useCmdStore.getState().selectedId).toBe(null);
  });

  it("does not delete when the confirmation is declined", () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    invoke.mockResolvedValue(undefined);
    render(<CmdList />);
    fireEvent.click(screen.getAllByLabelText("delete")[0]);
    expect(invoke).not.toHaveBeenCalledWith("delete_cmd", expect.anything());
    expect(useCmdStore.getState().cmds.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("deletes when the confirmation is accepted", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    invoke.mockResolvedValue(undefined);
    render(<CmdList />);
    fireEvent.click(screen.getAllByLabelText("delete")[0]);
    await vi.waitFor(() => {
      expect(invoke).toHaveBeenCalledWith("delete_cmd", { id: "a" });
    });
    expect(useCmdStore.getState().cmds.map((c) => c.id)).toEqual(["b"]);
  });

  it("surfaces a run failure as output and resets status to stopped", async () => {
    invoke.mockRejectedValue(new Error("cwd not found"));
    render(<CmdList />);
    const runBtn = screen.getAllByLabelText("run")[0];
    fireEvent.click(runBtn);
    await vi.waitFor(() => {
      expect(useCmdStore.getState().statuses.a).toBe("stopped");
    });
    const lines = useCmdStore.getState().outputs.a;
    expect(lines).toHaveLength(1);
    expect(lines[0].text).toContain("cwd not found");
    expect(lines[0].is_stderr).toBe(true);
  });

  it("renders folders with a header and collapses them", () => {
    const [a, b] = useCmdStore.getState().cmds;
    useCmdStore.setState({ cmds: [a, { ...b, group: "Web" }] });
    render(<CmdList />);
    const folder = within(screen.getByTestId("folder-Web"));
    expect(screen.getByText("Beta")).toBeInTheDocument();
    fireEvent.click(folder.getByRole("button", { expanded: true }));
    expect(screen.queryByText("Beta")).not.toBeInTheDocument();
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    fireEvent.click(folder.getByRole("button", { expanded: false }));
    expect(screen.getByText("Beta")).toBeInTheDocument();
  });

  it("shows empty folders", () => {
    useCmdStore.setState({ folders: ["Empty"] });
    render(<CmdList />);
    expect(screen.getByTestId("folder-Empty")).toBeInTheDocument();
    expect(screen.getByText(/Empty — drag/)).toBeInTheDocument();
  });

  it("deleting a folder applies the returned layout", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const cmds = useCmdStore.getState().cmds;
    useCmdStore.setState({ folders: ["Web"] });
    invoke.mockResolvedValue({ cmds, folders: [] });
    render(<CmdList />);
    fireEvent.click(screen.getByLabelText("delete folder Web"));
    await vi.waitFor(() => {
      expect(invoke).toHaveBeenCalledWith("delete_folder", { name: "Web" });
      expect(useCmdStore.getState().folders).toEqual([]);
    });
  });
});

describe("groupCmds", () => {
  const c = (id: string, group?: string | null) => ({
    id,
    name: id,
    cmd: id,
    sudo: false,
    finish_prompt: false,
    auto_restart: false,
    env: {},
    group,
  });

  it("puts ungrouped first, then listed folders (even empty), then unlisted", () => {
    const sections = groupCmds(
      [c("1", "B"), c("2"), c("3", "X"), c("4", "B"), c("5", "  ")],
      ["E", "B"],
    );
    expect(sections.map((s) => [s.group, s.cmds.map((x) => x.id)])).toEqual([
      [null, ["2", "5"]],
      ["E", []],
      ["B", ["1", "4"]],
      ["X", ["3"]],
    ]);
  });

  it("omits the ungrouped section when nothing is ungrouped", () => {
    expect(groupCmds([], [])).toEqual([]);
    expect(groupCmds([c("1", "A")], ["A"]).map((s) => s.group)).toEqual(["A"]);
  });

  describe("planDrop", () => {
    // Displayed: 2 | A: 1, 3 | B: (empty) | C: 4
    const cmds = [c("1", "A"), c("2"), c("3", "A"), c("4", "C")];
    const folders = ["A", "B", "C"];
    const drop = (from: string, to: string) =>
      planDrop(cmds, folders, from, to);

    it("reorders cmds within a folder in displayed order", () => {
      expect(drop("3", "1")).toEqual({
        ids: ["2", "3", "1", "4"],
        regrouped: null,
      });
    });

    it("adopts the folder of the cmd it is dropped on", () => {
      expect(drop("2", "3")).toMatchObject({
        ids: ["1", "3", "2", "4"],
        regrouped: { id: "2", group: "A" },
      });
      expect(drop("1", "2")).toMatchObject({
        regrouped: { id: "1", group: null },
      });
    });

    it("dropping on a folder header makes it that folder's first cmd", () => {
      expect(drop("2", "folder:C")).toMatchObject({
        ids: ["1", "3", "2", "4"],
        regrouped: { id: "2", group: "C" },
      });
      // Empty folder: position doesn't matter, only the folder does.
      expect(drop("1", "folder:B")).toMatchObject({
        regrouped: { id: "1", group: "B" },
      });
    });

    it("reorders folders", () => {
      expect(drop("folder:C", "folder:A")).toEqual({
        folders: ["C", "A", "B"],
      });
      expect(drop("folder:A", "4")).toEqual({ folders: ["B", "C", "A"] });
      expect(drop("folder:C", "2")).toEqual({ folders: ["C", "A", "B"] });
      expect(drop("folder:A", "3")).toBeNull();
    });
  });
});
