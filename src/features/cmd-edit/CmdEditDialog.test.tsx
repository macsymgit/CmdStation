import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async () => () => {}),
}));

import { useCmdStore } from "../../store/cmds";
import { CmdEditDialog } from "./CmdEditDialog";

describe("CmdEditDialog", () => {
  beforeEach(() => {
    invoke.mockReset();
    useCmdStore.setState({
      cmds: [],
      outputs: {},
      statuses: {},
      selectedId: null,
    });
  });

  it("save is disabled when name or cmd empty", () => {
    render(<CmdEditDialog open onOpenChange={() => {}} />);
    expect(screen.getByText("Save")).toBeDisabled();
  });

  it("submits a new cmd via save_cmd", async () => {
    invoke.mockImplementation(async (name: string, args?: { cmd: unknown }) =>
      name === "list_folders" ? [] : args?.cmd,
    );
    render(<CmdEditDialog open onOpenChange={() => {}} />);
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "dev" },
    });
    fireEvent.change(screen.getByLabelText("Command"), {
      target: { value: "npm run dev" },
    });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith(
        "save_cmd",
        expect.objectContaining({
          cmd: expect.objectContaining({ name: "dev", cmd: "npm run dev" }),
        }),
      ),
    );
  });
});
