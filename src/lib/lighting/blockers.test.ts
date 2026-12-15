import { describe, expect, it } from "vitest";
import { createMap, createStructureLayer } from "$lib/map/document";
import { rectangleShape } from "$lib/shapes/shapes";
import { createRoom, createStructure } from "$lib/structures/structures";
import { blockersWithin, lightBlockers, shadowEdges, sightBlockers } from "./blockers";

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
  const door = { x1: 0, y1: 0, x2: 0, y2: 100, blocksLight: true, secret: false, locked: false };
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
    map.doors = [{ id: "ajar", x1: 100, y1: 0, x2: 200, y2: 0, open: true, blocksLight: true, secret: false, locked: false }];
    expect(lightBlockers(map)).toEqual([
      { x1: 0, y1: 0, x2: 100, y2: 0 },
      { x1: 200, y1: 0, x2: 300, y2: 0 },
      { x1: 300, y1: 0, x2: 300, y2: 300 },
    ]);
  });
});

describe("lightBlockers with structures", () => {
  it("blocks light at a structure's walls and its closed doors, but not its open ones", () => {
    const map = createMap("Test", 10, 10, 100);
    const room = createRoom(rectangleShape({ x: 0, y: 0 }, { x: 100, y: 100 }), null);
    const structure = createStructure(room, null, { asset: "door.png", scale: 1 }, null);
    structure.doors = [
      { id: "shut", x1: 25, y1: 0, x2: 75, y2: 0, open: false, secret: false, locked: false },
      { id: "open", x1: 25, y1: 100, x2: 75, y2: 100, open: true, secret: false, locked: false },
    ];
    map.layers.push({ ...createStructureLayer("Buildings"), structures: [structure] });

    const blockers = lightBlockers(map);

    expect(blockers).toContainEqual({ x1: 25, y1: 0, x2: 75, y2: 0 });
    expect(blockers).not.toContainEqual({ x1: 25, y1: 100, x2: 75, y2: 100 });
    expect(blockers).toHaveLength(7);
  });

  it("lets light through a closed door with no art, since it is drawn as a bare opening", () => {
    const map = createMap("Test", 10, 10, 100);
    const structure = createStructure(createRoom(rectangleShape({ x: 0, y: 0 }, { x: 100, y: 100 }), null), null, null, null);
    structure.doors = [{ id: "gap", x1: 25, y1: 0, x2: 75, y2: 0, open: false, secret: false, locked: false }];
    map.layers.push({ ...createStructureLayer("Buildings"), structures: [structure] });

    expect(lightBlockers(map)).not.toContainEqual({ x1: 25, y1: 0, x2: 75, y2: 0 });
  });
});

describe("sightBlockers", () => {
  it("stops sight at walls and closed doors that let light through", () => {
    expect(sightBlockers(mapWithWalls())).toEqual([
      { x1: 0, y1: 0, x2: 300, y2: 0 },
      { x1: 300, y1: 0, x2: 300, y2: 300 },
      { x1: 0, y1: 500, x2: 300, y2: 500 },
      { x1: 0, y1: 0, x2: 0, y2: 100 },
      { x1: 80, y1: 0, x2: 80, y2: 100 },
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

describe("shadowEdges", () => {
  const crate = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ];

  it("casts from the far side of a solid, so its near face stays lit", () => {
    const edges = shadowEdges(crate, { x: 50, y: -200 });

    expect(edges).toContainEqual({ x1: 100, y1: 100, x2: 0, y2: 100 });
    expect(edges).not.toContainEqual({ x1: 0, y1: 0, x2: 100, y2: 0 });
  });

  it("casts from both far sides when the light is off a corner", () => {
    expect(shadowEdges(crate, { x: -200, y: -200 })).toHaveLength(2);
  });

  it("lets a light inside the solid shine out", () => {
    expect(shadowEdges(crate, { x: 50, y: 50 })).toEqual([]);
  });
});
