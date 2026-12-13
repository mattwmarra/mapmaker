import { describe, expect, it } from "vitest";
import type { PaintMark } from "$lib/map/document";
import { rectangleShape } from "$lib/shapes/shapes";
import { markBounds, marksOverlap } from "./softMask";

const mark = (x: number, softness: number): PaintMark => ({
  id: String(x),
  pattern: null,
  shape: rectangleShape({ x, y: 0 }, { x: x + 100, y: 100 }),
  softness,
  opacity: 1,
});

describe("markBounds", () => {
  it("grows the shape by its fading edge", () => {
    expect(markBounds(mark(0, 20))).toEqual({ x: -20, y: -20, width: 140, height: 140 });
  });
});

describe("marksOverlap", () => {
  it("counts marks whose fading edges reach each other", () => {
    expect(marksOverlap(mark(0, 20), mark(130, 20))).toBe(true);
  });

  it("leaves apart marks whose edges stop short", () => {
    expect(marksOverlap(mark(0, 0), mark(130, 0))).toBe(false);
  });
});
