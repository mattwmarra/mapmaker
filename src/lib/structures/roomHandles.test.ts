import { describe, expect, it } from "vitest";
import { ellipseShape, rectangleShape } from "$lib/shapes/shapes";
import { handlesFor, resizing } from "./roomHandles";

const bounds = { minX: 0, minY: 0, maxX: 200, maxY: 100 };

describe("handlesFor", () => {
  it("gives a rectangle a handle at each corner and side, and other shapes only corners", () => {
    expect(handlesFor(rectangleShape({ x: 0, y: 0 }, { x: 200, y: 100 }))).toHaveLength(8);
    expect(handlesFor(ellipseShape({ x: 0, y: 0 }, { x: 200, y: 100 }))).toHaveLength(4);
  });
});

describe("resizing", () => {
  it("moves the side under the handle and keeps the opposite side in place", () => {
    const resize = resizing(bounds, { u: 1, v: 0.5 }, { x: 300, y: 80 }, false, 50);

    expect(resize({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(resize({ x: 200, y: 100 })).toEqual({ x: 300, y: 100 });
  });

  it("scales evenly from the opposite corner", () => {
    const resize = resizing(bounds, { u: 0, v: 0 }, { x: -200, y: 50 }, true, 50);

    expect(resize({ x: 200, y: 100 })).toEqual({ x: 200, y: 100 });
    expect(resize({ x: 0, y: 0 })).toEqual({ x: -200, y: -100 });
  });

  it("stops at the smallest size rather than turning the room inside out", () => {
    const resize = resizing(bounds, { u: 1, v: 1 }, { x: -100, y: -100 }, false, 50);

    expect(resize({ x: 200, y: 100 })).toEqual({ x: 50, y: 50 });
  });
});
