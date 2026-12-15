import { describe, expect, it } from "vitest";
import { createFloorLayer, createMap, createStructureLayer, type Shape, type StructureDoor } from "$lib/map/document";
import { rectangleShape } from "$lib/shapes/shapes";
import { createRoom } from "$lib/structures/structures";
import { analyzeFlow } from "./flow";

const CELL = 100;

// In squares, from the top left corner.
const box = (column: number, row: number, width: number, height: number) =>
  rectangleShape({ x: column * CELL, y: row * CELL }, { x: (column + width) * CELL, y: (row + height) * CELL });

const door = (id: string, x1: number, y1: number, x2: number, y2: number): StructureDoor => ({
  id,
  x1: x1 * CELL,
  y1: y1 * CELL,
  x2: x2 * CELL,
  y2: y2 * CELL,
  open: false,
  secret: false,
  locked: false,
});

// One structure of the rooms, named a, b, c and on in order.
function dungeon(shapes: Shape[], doors: StructureDoor[], windows: StructureDoor[] = []) {
  const map = createMap("Test", 20, 20, CELL);
  const rooms = shapes.map((shape, i) => ({ ...createRoom(shape, null), id: "abcdefgh"[i] }));
  const structure = { id: "s", rooms, wall: null, door: null, window: null, doors, windows };
  map.layers.push({ ...createStructureLayer("Rooms"), structures: [structure] });
  return map;
}

// Three rooms side by side, three squares each, with a door through each wall between them.
const row = (extra: StructureDoor[] = []) =>
  dungeon([box(1, 1, 3, 3), box(4, 1, 3, 3), box(7, 1, 3, 3)], [door("ab", 4, 2, 4, 3), door("bc", 7, 2, 7, 3), ...extra]);

describe("analyzeFlow", () => {
  it("finds the dead ends at both ends of a row of rooms, and the room and doors between them as chokepoints", () => {
    const flow = analyzeFlow(row());

    expect([...flow.deadEnds].sort()).toEqual(["a", "c"]);
    expect([...flow.chokeRooms]).toEqual(["b"]);
    expect([...flow.chokeDoors].sort()).toEqual(["ab", "bc"]);
    expect(flow.loops).toEqual([]);
  });

  it("finds a ring of rooms as a loop with no dead end or chokepoint", () => {
    const map = dungeon(
      [box(0, 0, 3, 3), box(3, 0, 3, 3), box(3, 3, 3, 3), box(0, 3, 3, 3)],
      [door("ab", 3, 1, 3, 2), door("bc", 4, 3, 5, 3), door("cd", 3, 4, 3, 5), door("da", 1, 3, 2, 3)],
    );

    const flow = analyzeFlow(map);

    expect(flow.loops).toHaveLength(1);
    expect(flow.loops[0]).toMatchObject({ length: 12, fake: false });
    expect(flow.deadEnds.size + flow.chokeRooms.size + flow.chokeDoors.size).toBe(0);
  });

  it("calls a loop around a single square fake", () => {
    const map = dungeon(
      [box(0, 0, 1, 1), box(1, 0, 1, 1), box(1, 1, 1, 1), box(0, 1, 1, 1)],
      [door("ab", 1, 0, 1, 1), door("bc", 1, 1, 2, 1), door("cd", 1, 1, 1, 2), door("da", 0, 1, 1, 1)],
    );

    expect(analyzeFlow(map).loops.map((l) => l.fake)).toEqual([true]);
  });

  it("counts squares walked from a door out of the map", () => {
    const flow = analyzeFlow(row([door("way in", 1, 2, 1, 3)]));

    expect(flow.entrances).toBe(1);
    expect(Object.fromEntries(flow.distances)).toEqual({ a: 1.5, b: 4.5, c: 7.5 });
  });

  it("counts squares walked from a room marked as an entrance", () => {
    const map = row();
    const rooms = map.layers.flatMap((l) => (l.kind === "structure" ? l.structures[0].rooms : []));
    rooms[2].entrance = true;

    const flow = analyzeFlow(map);

    expect(flow.distances.get("c")).toBe(0);
    expect(flow.distances.get("a")).toBe(6);
  });

  it("shows a window between rooms without letting anyone through it", () => {
    const map = dungeon([box(1, 1, 3, 3), box(4, 1, 3, 3)], [], [door("pane", 4, 2, 4, 3)]);

    const flow = analyzeFlow(map);

    expect(flow.passages).toMatchObject([{ id: "pane", kind: "window", from: "a", to: "b" }]);
    expect(flow.deadEnds.size).toBe(0);
  });

  it("takes open floor outside the rooms as a space of its own", () => {
    const map = row([door("yard", 2, 4, 3, 4)]);
    map.layers.unshift({ ...createFloorLayer("Ground"), areas: [{ id: "grass", pattern: "grass.png", scale: 1, shape: box(0, 0, 12, 8) }] });

    const flow = analyzeFlow(map);
    const yard = flow.spaces.find((s) => s.room === null)!;

    expect(flow.spaces).toHaveLength(4);
    expect(flow.passages.find((p) => p.id === "yard")).toMatchObject({ from: yard.id, to: "a" });
  });
});
