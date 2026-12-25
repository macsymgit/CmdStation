import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderAnsi } from "./ansi";

describe("renderAnsi", () => {
  it("renders plain text unchanged", () => {
    render(<div>{renderAnsi("hello")}</div>);
    expect(screen.getByText("hello")).toBeInTheDocument();
  });

  it("applies color from ANSI escape codes", () => {
    render(<div>{renderAnsi("[31mred text[0m")}</div>);
    expect(screen.getByText("red text")).toHaveStyle({
      color: "rgb(187, 0, 0)",
    });
  });
});
