import { describe, expect, it } from "vitest";
import type { Shape, Structure } from "$lib/map/document";
import { ellipseShape, rectangleShape } from "$lib/shapes/shapes";
import { joinRoom, placeRoom, type Join } from "./joining";
import { createRoom, createStructure, wallLines } from "./structures";

const box = (x: number, y: number, width: number, height: number) =>
  rectangleShape({ x, y }, { x: x + width, y: y + height });

const structureOf = (...shapes: Shape[]) => {
  const [first, ...rest] = shapes.map((shape) => createRoom(shape, null));
  return { ...createStructure(first, null, null, null), rooms: [first, ...rest] };
};

const looks = { floor: null, wall: null, door: null, window: null, doorSpan: null };

function drawAndJoin(structures: Structure[], drawn: Shape, join: Join) {
  const placed = placeRoom(structures, drawn, null)!;
  return joinRoom({ layerId: "layer", drawnOn: structures, ...placed, looks }, join, 100);
}

describe("placeRoom", () => {
  it("trims a new room around the rooms it overlaps and finds the ones it touches", () => {
    const structure = structureOf(box(0, 0, 200, 200));

    const placed = placeRoom([structure], box(100, 0, 300, 100), null)!;

    expect(placed.touched.map((t) => t.room)).toEqual(structure.rooms);
  });

  it("splits a room drawn wholly inside it", () => {
    const structure = structureOf(box(0, 0, 400, 400));

    const placed = placeRoom([structure], box(0, 0, 100, 100), null)!;

    expect(placed.room.shape).toEqual(box(0, 0, 100, 100));
    expect(placed.touched).toHaveLength(1);
    expect(placed.structures[0].rooms[0].shape).not.toEqual(structure.rooms[0].shape);
  });

  it("refuses a room drawn over rooms with no space left", () => {
    const structure = structureOf(box(0, 0, 100, 100), box(100, 0, 100, 100));

    expect(placeRoom([structure], box(50, 0, 100, 100), null)).toBeNull();
  });
});

describe("joinRoom", () => {
  it("puts a door into each room a corridor touches", () => {
    const west = structureOf(box(0, 0, 200, 200));
    const east = structureOf(box(500, 0, 200, 200));

    const joined = drawAndJoin([west, east], box(200, 50, 300, 100), "door");

    expect(joined.structures).toHaveLength(1);
    expect(joined.structures[0].doors.map((d) => d.x1).sort()).toEqual([200, 500]);
    expect(joined.doorless).toBe(false);
  });

  it("leaves the wall solid and says so when it is too short for a door", () => {
    const room = structureOf(box(0, 0, 200, 200));

    const joined = drawAndJoin([room], box(200, 150, 100, 50), "door");

    expect(joined.structures[0].doors).toEqual([]);
    expect(joined.doorless).toBe(true);
  });

  it("puts a door in a curved wall", () => {
    const round = structureOf(ellipseShape({ x: 0, y: 0 }, { x: 600, y: 400 }));

    const joined = drawAndJoin([round], box(500, 100, 300, 200), "door");

    expect(joined.structures[0].doors).toHaveLength(1);
  });

  it("joins behind a solid wall", () => {
    const room = structureOf(box(0, 0, 200, 200));

    const joined = drawAndJoin([room], box(200, 0, 200, 200), "wall");

    expect(joined.structures[0].rooms).toHaveLength(2);
    expect(joined.structures[0].doors).toEqual([]);
  });

  it("opens a new room into the room it touches as one room with no wall between", () => {
    const room = structureOf(box(0, 0, 200, 200));

    const joined = drawAndJoin([room], box(200, 0, 100, 100), "open");

    expect(joined.structures[0].rooms).toHaveLength(1);
    expect(joined.picked.roomId).toBe(room.rooms[0].id);
    expect(wallLines(joined.structures[0]).some((w) => w.x1 === 200 && w.x2 === 200 && w.y1 < 100)).toBe(false);
  });

  it("drops a door left in a wall that opening up took away", () => {
    const structure = structureOf(box(0, 0, 200, 200), box(200, 0, 200, 200));
    structure.doors = [{ id: "between", x1: 200, y1: 50, x2: 200, y2: 150, open: false, secret: false, locked: false }];

    const joined = drawAndJoin([structure], box(0, 200, 400, 100), "open");

    expect(joined.structures[0].doors).toEqual([]);
  });
});
