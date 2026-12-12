import { describe, expect, it } from "vitest";
import { snapPoint } from "./snap";

const cell = 100;

describe("snapPoint", () => {
  it("centers a one-square asset in the square under the cursor", () => {
    expect(snapPoint({ x: 130, y: 260 }, { width: 100, height: 100 }, cell)).toEqual({ x: 150, y: 250 });
  });

  it("centers a two-by-two asset on the nearest grid intersection", () => {
    expect(snapPoint({ x: 130, y: 260 }, { width: 200, height: 200 }, cell)).toEqual({ x: 100, y: 300 });
  });

  it("lines up each axis of a two-by-one asset on its own terms", () => {
    expect(snapPoint({ x: 130, y: 260 }, { width: 200, height: 100 }, cell)).toEqual({ x: 100, y: 250 });
  });

  it("treats a slightly oversized asset by the squares it mostly covers", () => {
    expect(snapPoint({ x: 130, y: 260 }, { width: 104, height: 96 }, cell)).toEqual({ x: 150, y: 250 });
  });
});
