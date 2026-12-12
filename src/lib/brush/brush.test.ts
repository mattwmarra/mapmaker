import { describe, expect, it } from "vitest";
import { clampSize, steppedSize } from "./brush";

describe("steppedSize", () => {
  it("grows and shrinks by a quarter on each press", () => {
    expect(steppedSize(4, 1)).toBe(5);
    expect(steppedSize(5, -1)).toBe(4);
  });

  it("still moves when rounding would undo a step at the small end", () => {
    expect(steppedSize(0.25, 1)).toBe(0.5);
    expect(steppedSize(0.5, -1)).toBe(0.25);
  });

  it("stops at the smallest and largest sizes", () => {
    expect(steppedSize(0.25, -1)).toBe(0.25);
    expect(steppedSize(32, 1)).toBe(32);
  });
});

describe("clampSize", () => {
  it("rounds to quarter squares", () => {
    expect(clampSize(2.6)).toBe(2.5);
  });
});
