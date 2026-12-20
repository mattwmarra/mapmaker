import { describe, expect, it } from "vitest";
import { createMap, newId } from "$lib/map/document";
import { cleanWallPoints, dashes, isClosed, outlineWalls, snapWallPoint, wallEdges, wallOrDoorAt } from "./walls";

function mapWithWalls() {
  const map = createMap("Test", 10, 10, 100);
  const wall = { id: newId(), points: [{ x: 0, y: 0 }, { x: 300, y: 0 }], blocksLight: true };
  const door = { id: newId(), x1: 100, y1: 0, x2: 200, y2: 0, open: false, blocksLight: true, secret: false, locked: false };
  map.walls = [wall];
  map.doors = [door];
  return { map, wall, door };
}

describe("snapWallPoint", () => {
  it("joins an existing point within reach before trying the grid", () => {
    const { map } = mapWithWalls();
    expect(snapWallPoint({ x: 292, y: 6 }, map, 10, true)).toEqual({ x: 300, y: 0 });
  });

  it("lands on the nearest grid corner otherwise", () => {
    const { map } = mapWithWalls();
    expect(snapWallPoint({ x: 140, y: 260 }, map, 10, true)).toEqual({ x: 100, y: 300 });
  });

  it("leaves the point alone with grid snapping off", () => {
    const { map } = mapWithWalls();
    expect(snapWallPoint({ x: 140, y: 260 }, map, 10, false)).toEqual({ x: 140, y: 260 });
  });

  it("ignores the points of the wall being edited, so a dragged point does not stick to itself", () => {
    const { map, wall } = mapWithWalls();
    expect(snapWallPoint({ x: 295, y: 0 }, map, 10, false, wall.id)).toEqual({ x: 295, y: 0 });
  });
});

describe("wallOrDoorAt", () => {
  it("picks a door over the wall it sits in", () => {
    const { map, door } = mapWithWalls();
    expect(wallOrDoorAt(map, { x: 150, y: 4 }, 6)).toEqual({ kind: "door", id: door.id });
  });

  it("picks a wall anywhere along it", () => {
    const { map, wall } = mapWithWalls();
    expect(wallOrDoorAt(map, { x: 260, y: -5 }, 6)).toEqual({ kind: "wall", id: wall.id });
  });

  it("picks nothing out of reach", () => {
    const { map } = mapWithWalls();
    expect(wallOrDoorAt(map, { x: 150, y: 20 }, 6)).toBeNull();
  });
});

describe("wallEdges", () => {
  it("cuts the opening a door sits in out of its wall", () => {
    const { map } = mapWithWalls();
    expect(wallEdges(map.walls, map.doors)).toEqual([
      { x1: 0, y1: 0, x2: 100, y2: 0 },
      { x1: 200, y1: 0, x2: 300, y2: 0 },
    ]);
  });

  it("keeps a wall whole when a door only crosses it", () => {
    const { map, door } = mapWithWalls();
    const crossing = { ...door, x1: 150, y1: -50, x2: 150, y2: 50 };
    expect(wallEdges(map.walls, [crossing])).toEqual([{ x1: 0, y1: 0, x2: 300, y2: 0 }]);
  });

  it("removes the whole wall under a door longer than it", () => {
    const { map, door } = mapWithWalls();
    expect(wallEdges(map.walls, [{ ...door, x1: -10, x2: 310 }])).toEqual([]);
  });

  it("leaves a wall whole when a door on the same line sits past its end", () => {
    const { map, door } = mapWithWalls();
    expect(wallEdges(map.walls, [{ ...door, x1: 400, x2: 500 }])).toEqual([{ x1: 0, y1: 0, x2: 300, y2: 0 }]);
  });
});

describe("cleanWallPoints", () => {
  it("drops points repeated by a double-click", () => {
    const points = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 0 }];
    expect(cleanWallPoints(points)).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }]);
  });
});

describe("isClosed", () => {
  it("is true only when the last point returns to the first", () => {
    const open = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    expect(isClosed({ id: "a", points: open, blocksLight: true })).toBe(false);
    expect(isClosed({ id: "a", points: [...open, { x: 0, y: 0 }], blocksLight: true })).toBe(true);
  });
});

describe("outlineWalls", () => {
  it("closes a wall around each outline that has an area, letting light through", () => {
    const triangle = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }];

    const walls = outlineWalls([triangle, []]);

    expect(walls).toHaveLength(1);
    expect(isClosed(walls[0])).toBe(true);
    expect(walls[0].blocksLight).toBe(false);
  });
});

describe("dashes", () => {
  it("breaks a line into evenly spaced dashes that start and end on a dash", () => {
    expect(dashes({ x1: 0, y1: 0, x2: 50, y2: 0 }, 10)).toEqual([
      { x1: 0, y1: 0, x2: 10, y2: 0 },
      { x1: 20, y1: 0, x2: 30, y2: 0 },
      { x1: 40, y1: 0, x2: 50, y2: 0 },
    ]);
  });

  it("keeps a line shorter than a dash whole", () => {
    expect(dashes({ x1: 0, y1: 0, x2: 0, y2: 4 }, 10)).toEqual([{ x1: 0, y1: 0, x2: 0, y2: 4 }]);
  });
});
