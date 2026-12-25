import { describe, expect, it } from "vitest";
import { clampSidebarWidth } from "./App";

describe("clampSidebarWidth", () => {
  it("clamps to [180, 600]", () => {
    expect(clampSidebarWidth(50)).toBe(180);
    expect(clampSidebarWidth(9999)).toBe(600);
    expect(clampSidebarWidth(320)).toBe(320);
  });
});
