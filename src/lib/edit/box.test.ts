import { describe, expect, it } from "vitest";
import { rectBetween, rectTouches } from "./box";

describe("rectBetween", () => {
  it("works whichever way the box was dragged", () => {
    expect(rectBetween({ x: 50, y: 10 }, { x: 20, y: 40 })).toEqual({ x: 20, y: 10, width: 30, height: 30 });
  });
});

describe("rectTouches", () => {
  const box = { x: 0, y: 0, width: 100, height: 100 };
  const square = (x: number, y: number) => [
    { x, y },
    { x: x + 20, y },
    { x: x + 20, y: y + 20 },
    { x, y: y + 20 },
  ];

  it("picks stamps that overlap the box only partly", () => {
    expect(rectTouches(box, square(90, 90))).toBe(true);
  });

  it("skips stamps entirely outside the box", () => {
    expect(rectTouches(box, square(120, 0))).toBe(false);
  });
});
