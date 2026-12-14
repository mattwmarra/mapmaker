import { describe, expect, it } from "vitest";
import { createMap, type FloorArea, type Shape } from "$lib/map/document";
import { polygonShape, rectangleShape, shapeBounds, withinMap } from "$lib/shapes/shapes";
import { eraseFloor, fillRegion, paintFloor } from "./paint";

const wood = { asset: "wood", scale: 1 };
const stone = { asset: "stone", scale: 1 };

const square = (x: number, y: number, size: number) => rectangleShape({ x, y }, { x: x + size, y: y + size });

function area(shape: Shape): number {
  const ring = (points: [number, number][]) =>
    Math.abs(points.slice(1).reduce((sum, [x, y], i) => sum + points[i][0] * y - x * points[i][1], 0)) / 2;
  return shape.reduce((sum, [outline, ...holes]) => sum + ring(outline) - holes.reduce((h, hole) => h + ring(hole), 0), 0);
}

describe("paintFloor", () => {
  it("starts a new area for a pattern the layer does not have yet", () => {
    const areas = paintFloor([], square(0, 0, 100), wood);

    expect(areas).toHaveLength(1);
    expect(areas[0].pattern).toBe("wood");
    expect(area(areas[0].shape)).toBe(10000);
  });

  it("fills both loops of a lasso that crosses itself", () => {
    const bowTie = polygonShape([
      { x: 0, y: 0 },
      { x: 100, y: 100 },
      { x: 100, y: 0 },
      { x: 0, y: 100 },
    ]);

    const areas = paintFloor([], withinMap(bowTie, createMap("Test", 1, 1, 100)), wood);

    expect(area(areas[0].shape)).toBe(5000);
  });

  it("joins overlapping paint of the same pattern into one area", () => {
    const first = paintFloor([], square(0, 0, 100), wood);
    const areas = paintFloor(first, square(50, 0, 100), wood);

    expect(areas).toHaveLength(1);
    expect(area(areas[0].shape)).toBe(15000);
  });

  it("cuts a different pattern out of the floor it is painted over", () => {
    const first = paintFloor([], square(0, 0, 100), wood);
    const areas = paintFloor(first, square(50, 0, 100), stone);

    expect(areas.map((a) => [a.pattern, area(a.shape)])).toEqual([
      ["wood", 5000],
      ["stone", 10000],
    ]);
  });

  it("keeps the same pattern at another scale as its own area", () => {
    const first = paintFloor([], square(0, 0, 100), wood);
    const areas = paintFloor(first, square(200, 0, 100), { asset: "wood", scale: 2 });

    expect(areas).toHaveLength(2);
  });

  it("adds nothing for paint that missed the map", () => {
    expect(paintFloor([], [], wood)).toEqual([]);
  });

  it("leaves areas the paint does not reach as they were", () => {
    const first = paintFloor([], square(0, 0, 100), wood);
    const areas = paintFloor(first, square(500, 500, 100), stone);

    expect(areas[0]).toBe(first[0]);
  });
});

describe("eraseFloor", () => {
  it("cuts a hole where the eraser lands inside an area", () => {
    const areas = eraseFloor(paintFloor([], square(0, 0, 300), wood), square(100, 100, 100));

    expect(areas[0].shape[0]).toHaveLength(2);
    expect(area(areas[0].shape)).toBe(80000);
  });

  it("removes an area erased completely", () => {
    const areas: FloorArea[] = paintFloor([], square(0, 0, 100), wood);

    expect(eraseFloor(areas, square(-10, -10, 200))).toEqual([]);
  });
});

describe("fillRegion", () => {
  const map = createMap("Test", 10, 10, 100);

  it("fills the bare ground around the floor up to its edges", () => {
    const areas = paintFloor([], square(200, 200, 300), wood);

    expect(area(fillRegion(areas, map, { x: 50, y: 50 }))).toBe(1_000_000 - 90_000);
  });

  it("fills only the side of a split floor that was clicked", () => {
    const band = rectangleShape({ x: 0, y: 400 }, { x: 1000, y: 500 });
    const areas = paintFloor([], band, wood);

    expect(shapeBounds(fillRegion(areas, map, { x: 50, y: 50 }))).toEqual({ minX: 0, minY: 0, maxX: 1000, maxY: 400 });
  });

  it("takes the patch of floor under the click", () => {
    const areas = paintFloor(paintFloor([], square(0, 0, 100), wood), square(500, 500, 100), wood);

    expect(area(fillRegion(areas, map, { x: 550, y: 550 }))).toBe(10_000);
  });
});
