import { describe, expect, it } from "vitest";
import type { WaterLook } from "$lib/map/document";
import { rectangleShape, shapeBounds } from "$lib/shapes/shapes";
import { eraseWater, paintWater } from "./water";

const pond: WaterLook = { deep: "#1d4a52", shallow: "#5b9a8b", shore: 100, foam: true, ripples: true, terrain: "difficult", pattern: null };
const lava: WaterLook = { deep: "#ff8a1f", shallow: "#4a1406", shore: 100, foam: false, ripples: true, terrain: "hazard", pattern: null };

const square = (x: number, y: number, size: number) => rectangleShape({ x, y }, { x: x + size, y: y + size });

describe("paintWater", () => {
  it("joins water drawn over a body into it", () => {
    const water = paintWater(paintWater([], square(0, 0, 100), pond), square(50, 0, 100), pond);

    expect(water).toHaveLength(1);
    expect(shapeBounds(water[0].shape)).toEqual({ minX: 0, minY: 0, maxX: 150, maxY: 100 });
  });

  it("joins water drawn up against a body's edge", () => {
    const water = paintWater(paintWater([], square(0, 0, 100), pond), square(100, 0, 100), pond);

    expect(water).toHaveLength(1);
    expect(water[0].shape).toHaveLength(1);
  });

  it("lays a texture over the whole body it joins", () => {
    const stream = { ...pond, pattern: { asset: "water.png", scale: 0.5 } };

    const water = paintWater(paintWater([], square(0, 0, 100), pond), square(50, 0, 100), stream);

    expect(water).toMatchObject([{ pattern: { asset: "water.png", scale: 0.5 } }]);
  });

  it("keeps the id of the body it joins", () => {
    const first = paintWater([], square(0, 0, 100), pond);

    const water = paintWater(first, square(50, 0, 100), pond);

    expect(water[0].id).toBe(first[0].id);
  });

  it("leaves bodies it does not touch as they were", () => {
    const first = paintWater([], square(0, 0, 100), pond);

    const water = paintWater(first, square(300, 0, 100), pond);

    expect(water).toHaveLength(2);
    expect(water[0]).toBe(first[0]);
  });

  it("joins two bodies bridged by one stroke", () => {
    const two = paintWater(paintWater([], square(0, 0, 100), pond), square(300, 0, 100), pond);

    const water = paintWater(two, rectangleShape({ x: 50, y: 25 }, { x: 350, y: 75 }), pond);

    expect(water).toHaveLength(1);
  });

  it("restyles the body it joins with the look it was drawn with", () => {
    const water = paintWater(paintWater([], square(0, 0, 100), pond), square(50, 0, 100), lava);

    expect(water[0]).toMatchObject(lava);
  });
});

describe("eraseWater", () => {
  it("cuts the erased part out of a body", () => {
    const water = eraseWater(paintWater([], square(0, 0, 100), pond), square(50, 0, 100));

    expect(water).toHaveLength(1);
    expect(shapeBounds(water[0].shape)).toEqual({ minX: 0, minY: 0, maxX: 50, maxY: 100 });
    expect(water[0]).toMatchObject(pond);
  });

  it("splits a body cut in two into two bodies", () => {
    const river = paintWater([], rectangleShape({ x: 0, y: 0 }, { x: 300, y: 100 }), pond);

    const water = eraseWater(river, rectangleShape({ x: 100, y: -10 }, { x: 200, y: 110 }));

    expect(water).toHaveLength(2);
    expect(water.map((body) => body.id)).toContain(river[0].id);
    expect(new Set(water.map((body) => body.id)).size).toBe(2);
  });

  it("removes a body erased whole", () => {
    const water = eraseWater(paintWater([], square(0, 0, 100), pond), square(-10, -10, 200));

    expect(water).toEqual([]);
  });
});
