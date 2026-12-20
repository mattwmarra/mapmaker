import { describe, expect, it } from "vitest";
import { createMap, createStructureLayer, type Shape } from "$lib/map/document";
import { ellipseShape, rectangleShape } from "$lib/shapes/shapes";
import {
  createRoom,
  createStructure,
  freeShape,
  joinRooms,
  openingAlong,
  openingAt,
  reshapeRooms,
  roomAt,
  slideOpening,
  structureSight,
  touchedRooms,
  wallLines,
  wallSegments,
  withRooms,
} from "./structures";

const box = (x: number, y: number, width: number, height: number) =>
  rectangleShape({ x, y }, { x: x + width, y: y + height });

const structureOf = (...shapes: Shape[]) => {
  const [first, ...rest] = shapes.map((shape) => createRoom(shape, null));
  return { ...createStructure(first, null, null, null), rooms: [first, ...rest] };
};

const totalLength = (segments: { x1: number; y1: number; x2: number; y2: number }[]) =>
  segments.reduce((sum, s) => sum + Math.hypot(s.x2 - s.x1, s.y2 - s.y1), 0);

describe("wallLines", () => {
  it("keeps a wall two rooms share once", () => {
    const structure = structureOf(box(0, 0, 100, 100), box(100, 0, 100, 100));

    expect(totalLength(wallLines(structure))).toBe(700);
  });

  it("splits a wall where a smaller room meets part of it", () => {
    const structure = structureOf(box(0, 0, 100, 300), box(100, 100, 100, 100));

    expect(totalLength(wallLines(structure))).toBe(1100);
  });
});

describe("wallSegments", () => {
  it("leaves an opening where a door sits", () => {
    const structure = structureOf(box(0, 0, 100, 100));
    structure.doors = [{ id: "door", x1: 25, y1: 0, x2: 75, y2: 0, open: false, secret: false, locked: false }];

    expect(totalLength(wallSegments(structure))).toBe(350);
  });

  it("leaves an opening where a window sits", () => {
    const structure = structureOf(box(0, 0, 100, 100));
    structure.windows = [{ id: "window", x1: 0, y1: 25, x2: 0, y2: 75 }];

    expect(totalLength(wallSegments(structure))).toBe(350);
  });
});

describe("touchedRooms", () => {
  it("finds the edge a new room shares with a room", () => {
    const structure = structureOf(box(0, 0, 100, 100));

    const [found] = touchedRooms([structure], box(100, 50, 100, 100));

    expect(found.structure).toBe(structure);
    expect(found.edges).toHaveLength(1);
    expect(found.edges[0]).toMatchObject({ x1: 100, x2: 100 });
    expect(totalLength(found.edges)).toBe(50);
  });

  it("finds each room of a structure the new room meets", () => {
    const structure = structureOf(box(0, 0, 100, 100), box(200, 0, 100, 100));

    expect(touchedRooms([structure], box(100, 0, 100, 100)).map((t) => t.room)).toEqual(structure.rooms);
  });

  it("ignores a room a gap away", () => {
    const structure = structureOf(box(0, 0, 100, 100));

    expect(touchedRooms([structure], box(110, 0, 100, 100))).toEqual([]);
  });

  it("ignores rooms that only meet at a corner", () => {
    const structure = structureOf(box(0, 0, 100, 100));

    expect(touchedRooms([structure], box(100, 100, 100, 100))).toEqual([]);
  });
});

describe("freeShape", () => {
  it("trims a new room back to the edge of the rooms it overlaps", () => {
    const structure = structureOf(box(0, 0, 100, 100));

    const shape = freeShape([structure], box(50, 0, 100, 100));

    expect(totalLength(touchedRooms([structure], shape)[0].edges)).toBe(100);
  });
});

describe("joinRooms", () => {
  it("merges every structure the room touches into one, keeping the first one's art", () => {
    const left = { ...structureOf(box(0, 0, 100, 100)), wall: { asset: "brick", scale: 1 } };
    const right = structureOf(box(200, 0, 100, 100));
    const middle = createRoom(box(100, 0, 100, 100), null);

    const joined = joinRooms([left, right], [left.id, right.id], middle, []);

    expect(joined).toHaveLength(1);
    expect(joined[0].rooms).toHaveLength(3);
    expect(joined[0].wall).toEqual({ asset: "brick", scale: 1 });
  });

  it("keeps the windows of every structure it merges", () => {
    const left = { ...structureOf(box(0, 0, 100, 100)), windows: [{ id: "west", x1: 0, y1: 25, x2: 0, y2: 75 }] };
    const right = { ...structureOf(box(200, 0, 100, 100)), windows: [{ id: "east", x1: 300, y1: 25, x2: 300, y2: 75 }] };

    const joined = joinRooms([left, right], [left.id, right.id], createRoom(box(100, 0, 100, 100), null), []);

    expect(joined[0].windows.map((w) => w.id)).toEqual(["west", "east"]);
  });
});

describe("withRooms", () => {
  it("drops the doors and windows of a room that is gone", () => {
    const structure = structureOf(box(0, 0, 100, 100), box(100, 0, 100, 100));
    structure.doors = [{ id: "east", x1: 200, y1: 25, x2: 200, y2: 75, open: false, secret: false, locked: false }];
    structure.windows = [{ id: "north", x1: 125, y1: 0, x2: 175, y2: 0 }];

    const changed = withRooms(structure, [structure.rooms[0]]);

    expect(changed.doors).toEqual([]);
    expect(changed.windows).toEqual([]);
  });

  it("keeps a door in a wall the remaining room still has", () => {
    const structure = structureOf(box(0, 0, 100, 100), box(100, 0, 100, 100));
    structure.doors = [{ id: "between", x1: 100, y1: 25, x2: 100, y2: 75, open: false, secret: false, locked: false }];

    expect(withRooms(structure, [structure.rooms[0]]).doors).toHaveLength(1);
  });
});

describe("reshapeRooms", () => {
  const map = createMap("Test", 20, 20, 100);
  const shift = (dx: number, dy: number) => (p: { x: number; y: number }) => ({ x: p.x + dx, y: p.y + dy });

  it("carries the doors and windows in a moved room's walls along with it", () => {
    const structure = structureOf(box(0, 0, 200, 200));
    structure.doors = [{ id: "door", x1: 200, y1: 0, x2: 200, y2: 100, open: false, secret: false, locked: false }];
    structure.windows = [{ id: "window", x1: 0, y1: 100, x2: 0, y2: 200 }];

    const [moved] = reshapeRooms([structure], [structure.rooms[0].id], shift(300, 0), map)!;

    expect(moved.rooms[0].shape).toEqual(box(300, 0, 200, 200));
    expect(moved.doors[0]).toMatchObject({ x1: 500, y1: 0, x2: 500, y2: 100 });
    expect(moved.windows[0]).toMatchObject({ x1: 300, x2: 300 });
    expect([moved.windows[0].y1, moved.windows[0].y2].sort()).toEqual([100, 200]);
  });

  it("fits a door back into a resized wall, and drops one where the wall is now too short", () => {
    const structure = structureOf(box(0, 0, 400, 200));
    structure.doors = [
      { id: "north", x1: 100, y1: 0, x2: 200, y2: 0, open: false, secret: false, locked: false },
      { id: "east", x1: 400, y1: 0, x2: 400, y2: 200, open: false, secret: false, locked: false },
    ];
    const squash = (p: { x: number; y: number }) => ({ x: p.x, y: p.y / 2 });

    const [resized] = reshapeRooms([structure], [structure.rooms[0].id], squash, map)!;

    expect(resized.doors.map((d) => d.id)).toEqual(["north"]);
  });

  it("leaves a door shared with a room that stays where it is in place while the other room grows", () => {
    const pair = structureOf(box(0, 0, 200, 200), box(200, 0, 200, 200));
    pair.doors = [{ id: "between", x1: 200, y1: 100, x2: 200, y2: 200, open: false, secret: false, locked: false }];
    const grow = (p: { x: number; y: number }) => ({ x: 100 + (p.x - 100) * 2, y: 100 + (p.y - 100) * 2 });

    const [grown] = reshapeRooms([pair], [pair.rooms[0].id], grow, map)!;

    expect(grown.doors).toEqual(pair.doors);
  });

  it("gives way to the rooms it is moved over", () => {
    const left = structureOf(box(0, 0, 200, 200));
    const right = structureOf(box(300, 0, 200, 200));

    const moved = reshapeRooms([left, right], [left.rooms[0].id], shift(200, 0), map)!;

    expect(moved[0].rooms[0].shape).toEqual(box(200, 0, 100, 200));
  });

  it("moves rooms side by side together without one giving way to the other", () => {
    const pair = structureOf(box(0, 0, 200, 200), box(200, 0, 200, 200));

    const [moved] = reshapeRooms([pair], pair.rooms.map((r) => r.id), shift(200, 0), map)!;

    expect(moved.rooms.map((r) => r.shape)).toEqual([box(200, 0, 200, 200), box(400, 0, 200, 200)]);
  });
});

describe("slideOpening", () => {
  it("slides a door along its wall to the whole squares nearest the point", () => {
    const structure = structureOf(box(0, 0, 400, 200));
    structure.doors = [{ id: "door", x1: 0, y1: 0, x2: 100, y2: 0, open: false, secret: false, locked: false }];

    const slid = slideOpening(structure, "door", { x: 260, y: 40 }, 100);

    expect(slid.doors[0]).toMatchObject({ x1: 200, y1: 0, x2: 300, y2: 0 });
  });
});

describe("openingAt", () => {
  const wall = { x1: 0, y1: 0, x2: 400, y2: 0 };

  it("centers the door on whole squares nearest the point", () => {
    expect(openingAt(wall, { x: 170, y: 5 }, 100, 100)).toMatchObject({ x1: 100, x2: 200 });
  });

  it("keeps the door within the wall near its end", () => {
    expect(openingAt(wall, { x: 395, y: 0 }, 100, 100)).toMatchObject({ x1: 300, x2: 400 });
  });

  it("refuses a door longer than the wall", () => {
    expect(openingAt(wall, { x: 200, y: 0 }, 500, 100)).toBeNull();
  });
});

describe("openingAlong", () => {
  const round = structureOf(ellipseShape({ x: 0, y: 0 }, { x: 600, y: 400 }));
  const walls = wallSegments(round);
  const side = walls.find((w) => w.x1 === 600)!;

  it("puts a door across the short sides of a curve", () => {
    const door = openingAlong(walls, side, { x: 600, y: 200 }, 100, 100)!;

    expect(Math.hypot(door.x2 - door.x1, door.y2 - door.y1)).toBeGreaterThanOrEqual(99.5);
    expect(Math.abs((door.y1 + door.y2) / 2 - 200)).toBeLessThan(20);
  });

  it("opens the curve between the door's ends and keeps the door when the rooms are unchanged", () => {
    const door = { id: "door", ...openingAlong(walls, side, { x: 600, y: 200 }, 100, 100)!, open: false, secret: false, locked: false };
    const withDoor = { ...round, doors: [door] };

    expect(totalLength(walls) - totalLength(wallSegments(withDoor))).toBeGreaterThan(100);
    expect(totalLength(walls) - totalLength(wallSegments(withDoor))).toBeLessThan(120);
    expect(withRooms(withDoor, withDoor.rooms).doors).toHaveLength(1);
  });

  it("does not bend a door around the corner of a room", () => {
    const room = structureOf(box(0, 0, 100, 100));
    const top = wallSegments(room)[0];

    expect(openingAlong(wallSegments(room), top, { x: 100, y: 0 }, 150, 100)).toBeNull();
  });
});

describe("roomAt", () => {
  it("finds the room under a point", () => {
    const structure = structureOf(box(0, 0, 100, 100), box(100, 0, 100, 100));

    expect(roomAt([structure], { x: 150, y: 50 })?.room).toBe(structure.rooms[1]);
    expect(roomAt([structure], { x: 250, y: 50 })).toBeNull();
  });
});

describe("structureSight", () => {
  it("leaves out structures on hidden layers", () => {
    const map = createMap("Test", 10, 10, 100);
    const layer = { ...createStructureLayer("Buildings"), structures: [structureOf(box(0, 0, 100, 100))] };
    map.layers.push(layer);

    expect(structureSight(map).edges).toHaveLength(4);
    layer.visible = false;
    expect(structureSight(map).edges).toEqual([]);
  });

  it("lets sight through a window, where a door would block it", () => {
    const map = createMap("Test", 10, 10, 100);
    const structure = structureOf(box(0, 0, 100, 100));
    structure.windows = [{ id: "window", x1: 0, y1: 25, x2: 0, y2: 75 }];
    map.layers.push({ ...createStructureLayer("Buildings"), structures: [structure] });

    const sight = structureSight(map);

    expect(totalLength(sight.edges)).toBe(350);
    expect(sight.doors).toEqual([]);
  });
});
