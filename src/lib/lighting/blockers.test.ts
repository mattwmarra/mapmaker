import { describe, expect, it } from "vitest";
import { createMap } from "$lib/map/document";
import { blockersWithin, lightBlockers } from "./blockers";

function mapWithWalls() {
  const map = createMap("Test", 10, 10, 100);
  const room = [
    { x: 0, y: 0 },
    { x: 300, y: 0 },
    { x: 300, y: 300 },
  ];
  map.walls = [
    { id: "room", points: room, blocksLight: true },
    { id: "window", points: [{ x: 0, y: 500 }, { x: 300, y: 500 }], blocksLight: false },
  ];
  const door = { x1: 0, y1: 0, x2: 0, y2: 100, blocksLight: true };
  map.doors = [
    { id: "shut", ...door, open: false },
    { id: "ajar", ...door, x1: 50, x2: 50, open: true },
    { id: "curtain", ...door, x1: 80, x2: 80, open: false, blocksLight: false },
  ];
  return map;
}

describe("lightBlockers", () => {
  it("splits blocking walls into edges and adds closed blocking doors", () => {
    expect(lightBlockers(mapWithWalls())).toEqual([
      { x1: 0, y1: 0, x2: 300, y2: 0 },
      { x1: 300, y1: 0, x2: 300, y2: 300 },
      { x1: 0, y1: 0, x2: 0, y2: 100 },
    ]);
  });

  it("lets light through an open door in a wall", () => {
    const map = mapWithWalls();
    map.doors = [{ id: "ajar", x1: 100, y1: 0, x2: 200, y2: 0, open: true, blocksLight: true }];
    expect(lightBlockers(map)).toEqual([
      { x1: 0, y1: 0, x2: 100, y2: 0 },
      { x1: 200, y1: 0, x2: 300, y2: 0 },
      { x1: 300, y1: 0, x2: 300, y2: 300 },
    ]);
  });
});

describe("blockersWithin", () => {
  it("keeps only edges that reach into the area", () => {
    const edges = lightBlockers(mapWithWalls());
    expect(blockersWithin(edges, { x: 250, y: 100, width: 100, height: 100 })).toEqual([
      { x1: 300, y1: 0, x2: 300, y2: 300 },
    ]);
  });
});
