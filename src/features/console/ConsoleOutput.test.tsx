import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async () => () => {}),
}));

// jsdom doesn't implement scrollIntoView
Element.prototype.scrollIntoView = vi.fn();

import { useCmdStore } from "../../store/cmds";
import { ConsoleOutput } from "./ConsoleOutput";

describe("ConsoleOutput", () => {
  beforeEach(() => {
    useCmdStore.setState({
      cmds: [],
      statuses: {},
      selectedId: "a",
      outputs: {
        a: [
          { id: "1", cmd_id: "a", text: "first line", is_stderr: false },
          { id: "2", cmd_id: "a", text: "error occurred", is_stderr: true },
          { id: "3", cmd_id: "a", text: "third line", is_stderr: false },
        ],
      },
    });
  });

  it("renders all output lines", () => {
    render(<ConsoleOutput />);
    expect(screen.getByText("first line")).toBeInTheDocument();
    expect(screen.getByText("error occurred")).toBeInTheDocument();
    expect(screen.getByText("third line")).toBeInTheDocument();
  });

  it("filters by search query", () => {
    render(<ConsoleOutput />);
    fireEvent.change(screen.getByPlaceholderText("Search output…"), {
      target: { value: "error" },
    });
    expect(screen.queryByText("first line")).not.toBeInTheDocument();
    expect(screen.getByText("error occurred")).toBeInTheDocument();
  });

  it("shows placeholder when no cmd selected", () => {
    useCmdStore.setState({ selectedId: null });
    render(<ConsoleOutput />);
    expect(screen.getByText("Select a command")).toBeInTheDocument();
  });
});
