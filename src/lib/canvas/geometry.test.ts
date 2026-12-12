import { describe, expect, it } from "vitest";
import { distanceToSegment } from "./geometry";

describe("distanceToSegment", () => {
  it("measures to the nearest end beyond the segment and straight across within it", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 10, y: 0 };
    expect(distanceToSegment({ x: 5, y: 3 }, a, b)).toBe(3);
    expect(distanceToSegment({ x: 13, y: 4 }, a, b)).toBe(5);
  });
});
