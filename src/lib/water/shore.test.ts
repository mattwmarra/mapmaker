import clipping from "polygon-clipping";
import { describe, expect, it } from "vitest";
import type { Point } from "$lib/canvas/viewport";
import { createMap } from "$lib/map/document";
import { rectangleShape } from "$lib/shapes/shapes";
import { shoreDistances, type ShoreDistances } from "./shore";

const map = createMap("Lake", 40, 40, 100);

function distanceAt(grid: ShoreDistances, point: Point) {
  const i = Math.floor((point.x - grid.x) / grid.step);
  const j = Math.floor((point.y - grid.y) / grid.step);
  return grid.distances[j * grid.columns + i];
}

describe("shoreDistances", () => {
  const pond = rectangleShape({ x: 1000, y: 1000 }, { x: 2000, y: 2000 });

  it("deepens from the shore toward the middle", () => {
    const grid = shoreDistances(pond, map, 120);

    expect(distanceAt(grid, { x: 1055, y: 1500 })).toBeCloseTo(55, -1);
    expect(distanceAt(grid, { x: 1255, y: 1500 })).toBeCloseTo(255, -1);
    expect(distanceAt(grid, { x: 1505, y: 1505 })).toBeCloseTo(495, -1);
  });

  it("is dry outside the water", () => {
    const grid = shoreDistances(pond, map, 120);

    expect(distanceAt(grid, { x: 995, y: 1500 })).toBe(0);
  });

  it("measures from an island's shore as well as the outer one", () => {
    const island = rectangleShape({ x: 1400, y: 1400 }, { x: 1600, y: 1600 });
    const grid = shoreDistances(clipping.difference(pond, island), map, 120);

    expect(distanceAt(grid, { x: 1505, y: 1505 })).toBe(0);
    expect(distanceAt(grid, { x: 1305, y: 1505 })).toBeCloseTo(95, -1);
  });

  it("stays deep where the water runs off the map", () => {
    const bay = rectangleShape({ x: 0, y: 1000 }, { x: 1000, y: 2000 });
    const grid = shoreDistances(bay, map, 120);

    expect(distanceAt(grid, { x: 5, y: 1505 })).toBeCloseTo(495, -1);
  });
});
