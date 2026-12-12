import { describe, expect, it } from "vitest";
import { pointInCircle } from "./scatter";

const sequence = (...values: number[]) => () => values.shift() ?? 0;

describe("pointInCircle", () => {
  it("places a quarter roll halfway out, since area grows with the square of the distance", () => {
    const point = pointInCircle({ x: 100, y: 100 }, 40, sequence(0.25, 0));
    expect(point.x).toBeCloseTo(120);
    expect(point.y).toBeCloseTo(100);
  });

  it("never leaves the circle", () => {
    for (let i = 0; i < 200; i++) {
      const point = pointInCircle({ x: 0, y: 0 }, 10);
      expect(Math.hypot(point.x, point.y)).toBeLessThanOrEqual(10);
    }
  });
});
