import { describe, expect, it } from "vitest";
import type { Point } from "$lib/canvas/viewport";
import { defaultScatter, pointInCircle, roundRandomly, scatterPoints, seededRandom, variation } from "./scatter";

const sequence = (...values: number[]) => () => values.shift() ?? 0;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const center = { x: 0, y: 0 };

describe("pointInCircle", () => {
  it("places a quarter roll halfway out, since area grows with the square of the distance", () => {
    const point = pointInCircle({ x: 100, y: 100 }, 40, sequence(0.25, 0));
    expect(point.x).toBeCloseTo(120);
    expect(point.y).toBeCloseTo(100);
  });

  it("never leaves the circle", () => {
    for (let i = 0; i < 200; i++) {
      expect(distance(pointInCircle(center, 10), center)).toBeLessThanOrEqual(10);
    }
  });
});

describe("seededRandom", () => {
  it("repeats the same numbers for the same seed, all between 0 and 1", () => {
    const first = Array.from({ length: 50 }, seededRandom(7));
    expect(Array.from({ length: 50 }, seededRandom(7))).toEqual(first);
    expect(first.every((n) => n >= 0 && n < 1)).toBe(true);
    expect(Array.from({ length: 50 }, seededRandom(8))).not.toEqual(first);
  });
});

describe("roundRandomly", () => {
  it("rounds up only when the roll falls under the fraction", () => {
    expect(roundRandomly(2.3, () => 0.2)).toBe(3);
    expect(roundRandomly(2.3, () => 0.4)).toBe(2);
  });
});

describe("scatterPoints", () => {
  it("places the full count when there is no spacing to keep", () => {
    expect(scatterPoints(center, 100, 30, 0, [])).toHaveLength(30);
  });

  it("keeps every point the minimum distance from the others and from existing stamps", () => {
    const existing = [{ x: 0, y: 0 }];
    const points = scatterPoints(center, 200, 40, 30, existing);
    const all = [...existing, ...points];
    for (const a of all) {
      for (const b of all) if (a !== b) expect(distance(a, b)).toBeGreaterThanOrEqual(30);
    }
  });

  it("keeps new points clear of thousands of existing stamps", () => {
    const existing = scatterPoints(center, 2000, 3000, 0, []);
    const points = scatterPoints(center, 2000, 3000, 20, existing);
    const nearest = (p: Point) => Math.min(...existing.map((e) => distance(e, p)));
    expect(points.every((p) => nearest(p) >= 20)).toBe(true);
  });

  it("stops short instead of overlapping once the circle is full", () => {
    expect(scatterPoints(center, 10, 50, 15, []).length).toBeLessThan(5);
  });
});

describe("variation", () => {
  it("stays inside every range", () => {
    const settings = { ...defaultScatter(), rotation: 90, scale: 0.2, shade: 0.5, fade: 0.4 };
    for (let i = 0; i < 200; i++) {
      const v = variation(settings);
      expect(Math.abs(v.rotation)).toBeLessThanOrEqual(Math.PI / 2);
      expect(v.scale).toBeGreaterThanOrEqual(0.8);
      expect(v.scale).toBeLessThanOrEqual(1.2);
      expect(parseInt(v.tint.slice(1, 3), 16)).toBeGreaterThanOrEqual(127);
      expect(v.opacity).toBeGreaterThanOrEqual(0.6);
    }
  });

  it("leaves stamps unchanged when every range is zero", () => {
    const still = { ...defaultScatter(), rotation: 0, scale: 0, flip: false, shade: 0, fade: 0 };
    expect(variation(still, () => 0.5)).toEqual({ rotation: 0, scale: 1, flipX: false, tint: "#ffffff", opacity: 1 });
  });
});
