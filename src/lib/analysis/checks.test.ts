import clipping from "polygon-clipping";
import { describe, expect, it } from "vitest";
import { createLight, defaultLightSettings } from "$lib/lighting/light";
import {
  createLabelLayer,
  createLightingLayer,
  createMap,
  createStampLayer,
  createStructureLayer,
  type MapDocument,
  type Shape,
  type StructureDoor,
} from "$lib/map/document";
import { rectangleShape } from "$lib/shapes/shapes";
import { createStamp } from "$lib/stamps/stamp";
import { createRoom } from "$lib/structures/structures";
import { checkMap, type CheckKind } from "./checks";

const CELL = 100;

// In squares, from the top left corner.
const box = (column: number, row: number, width: number, height: number) =>
  rectangleShape({ x: column * CELL, y: row * CELL }, { x: (column + width) * CELL, y: (row + height) * CELL });

const opening = (id: string, x1: number, y1: number, x2: number, y2: number): StructureDoor => ({
  id,
  x1: x1 * CELL,
  y1: y1 * CELL,
  x2: x2 * CELL,
  y2: y2 * CELL,
  open: false,
  secret: false,
  locked: false,
});

// One structure of the rooms, with door art so its doors are doors rather than bare doorways.
function building(shapes: Shape[], doors: StructureDoor[] = [], windows: StructureDoor[] = []) {
  const map = createMap("Test", 20, 20, CELL);
  const rooms = shapes.map((shape) => createRoom(shape, null));
  const structure = { id: "s", rooms, wall: null, door: { asset: "door.png", scale: 1 }, window: null, doors, windows };
  map.layers.push({ ...createStructureLayer("Rooms"), structures: [structure] });
  return map;
}

const furnish = (map: MapDocument, ...at: [number, number][]) =>
  map.layers.unshift({
    ...createStampLayer("Things", CELL),
    stamps: at.map(([x, y]) => createStamp("crate.png", { x: x * CELL, y: y * CELL }, 1)),
  });

// A torch at the point lighting the squares around it.
function light(map: MapDocument, x: number, y: number, squares: number) {
  const torch = createLight(defaultLightSettings(), { x: x * CELL, y: y * CELL }, { x: (x + squares) * CELL, y: y * CELL });
  map.layers.push({ ...createLightingLayer("Light"), lights: [torch] });
}

const found = (map: MapDocument, kind: CheckKind, outlines: { x: number; y: number }[][] = []) =>
  checkMap(map, outlines).filter((f) => f.kind === kind);

describe("checkMap light leaks", () => {
  // A room four squares wide with a closed door, and a torch in the middle lighting past its walls.
  function litRoom(windows: StructureDoor[] = []) {
    const map = building([box(2, 2, 4, 4)], [opening("door", 3, 6, 4, 6)], windows);
    light(map, 4, 4, 5);
    return map;
  }

  it("finds light leaving a closed room through a window", () => {
    const leaks = found(litRoom([opening("pane", 6, 3, 6, 4)]), "leak");

    expect(leaks).toHaveLength(1);
    expect(leaks[0].text).toContain("window");
    expect(leaks[0].at.x).toBe(600);
  });

  it("finds no leak from a room whose walls hold the light", () => {
    expect(found(litRoom(), "leak")).toEqual([]);
  });

  it("does not count a room with an open door as closed", () => {
    const map = litRoom([opening("pane", 6, 3, 6, 4)]);
    const structure = map.layers.flatMap((l) => (l.kind === "structure" ? l.structures : []))[0];
    structure.doors[0].open = true;

    expect(found(map, "leak")).toEqual([]);
  });
});

describe("checkMap narrow passages", () => {
  it("finds a door narrower than a square", () => {
    const map = building([box(1, 1, 3, 3), box(4, 1, 3, 3)], [opening("slit", 4, 2, 4, 2.5)]);

    expect(found(map, "narrow").map((f) => f.text)).toEqual(["Door is narrower than a square"]);
  });

  it("finds a corridor half a square wide", () => {
    expect(found(building([box(1, 1, 6, 0.5)]), "narrow")).toHaveLength(1);
  });

  it("lets a corridor one square wide pass", () => {
    expect(found(building([box(1, 1, 6, 1)]), "narrow")).toEqual([]);
  });

  it("finds where a room pinches between two wide parts", () => {
    const shape = clipping.union(box(0, 0, 3, 3), box(3, 1, 2, 0.5), box(5, 0, 3, 3));

    const narrow = found(building([shape]), "narrow");

    expect(narrow).toHaveLength(1);
    expect(narrow[0].at.x).toBeGreaterThan(300);
    expect(narrow[0].at.x).toBeLessThan(500);
  });
});

describe("checkMap lights with no source", () => {
  it("finds a torch with nothing under it", () => {
    const map = createMap("Test", 10, 10, CELL);
    light(map, 2, 2, 3);

    expect(found(map, "sourceless")).toHaveLength(1);
  });

  it("takes a stamp within half a square as the torch's source", () => {
    const map = createMap("Test", 10, 10, CELL);
    light(map, 2, 2, 3);
    furnish(map, [2.3, 2.2]);

    expect(found(map, "sourceless")).toEqual([]);
  });
});

describe("checkMap empty rooms", () => {
  it("finds a room with nothing in it", () => {
    const map = building([box(1, 1, 3, 3), box(4, 1, 3, 3)]);
    furnish(map, [2, 2]);

    expect(found(map, "empty").map((f) => f.at)).toEqual([{ x: 550, y: 250 }]);
  });

  it("counts a label as something in a room", () => {
    const map = building([box(1, 1, 3, 3)]);
    const label = { id: "l", text: "1", x: 250, y: 250, size: 40, rotation: 0, font: "serif" as const, color: "#000" };
    map.layers.push({ ...createLabelLayer("Keys"), labels: [{ ...label, outline: { color: "#fff", width: 0 }, align: "center" }] });

    expect(found(map, "empty")).toEqual([]);
  });
});

describe("checkMap squares partly blocked", () => {
  const square = (x: number, y: number, size: number) => [
    { x, y },
    { x: x + size, y },
    { x: x + size, y: y + size },
    { x, y: y + size },
  ];

  it("finds a pillar half covering the squares it stands on", () => {
    const partial = found(createMap("Test", 10, 10, CELL), "partial", [square(150, 100, 100)]);

    expect(partial.map((f) => f.text)).toEqual(["Light-blocking stamp covers part of 2 squares"]);
  });

  it("leaves a pillar filling its square alone", () => {
    expect(found(createMap("Test", 10, 10, CELL), "partial", [square(100, 100, 100)])).toEqual([]);
  });
});
