import { describe, expect, it } from "vitest";
import {
  createFloorLayer,
  createMap,
  createPaintLayer,
  createPathLayer,
  createStampLayer,
  createStructureLayer,
  newId,
  type Layer,
} from "$lib/map/document";
import { rectangleShape } from "$lib/shapes/shapes";
import { createStamp } from "$lib/stamps/stamp";
import { isSeen, pathSolids } from "./seen";

// A 100 px square crate at (500, 500), on a stamp layer with the given layers drawn over it.
function crateUnder(...above: Layer[]) {
  const map = createMap("Test", 10, 10, 100);
  const stamps = createStampLayer("Objects", 100);
  const crate = { ...createStamp("crate.webp", { x: 500, y: 500 }, 1), blocksLight: true };
  stamps.stamps.push(crate);
  map.layers = [stamps, ...above];
  const outline = [
    { x: 450, y: 450 },
    { x: 550, y: 450 },
    { x: 550, y: 550 },
    { x: 450, y: 550 },
  ];
  return { map, crate, stamps, outline };
}

const square = (from: number, to: number) => rectangleShape({ x: from, y: from }, { x: to, y: to });

function paint(from: number, to: number, opacity = 1) {
  const layer = createPaintLayer("Paint");
  layer.marks.push({ id: newId(), pattern: { asset: "dirt.jpg", scale: 1 }, shape: square(from, to), softness: 0, opacity });
  return layer;
}

describe("isSeen", () => {
  it("sees a stamp with nothing over it", () => {
    const { map, crate, outline } = crateUnder();

    expect(isSeen(map, crate, outline)).toBe(true);
  });

  it("does not see a stamp buried under paint", () => {
    const { map, crate, outline } = crateUnder(paint(0, 1000));

    expect(isSeen(map, crate, outline)).toBe(false);
  });

  it("sees a stamp that paint only partly covers", () => {
    const { map, crate, outline } = crateUnder(paint(0, 500));

    expect(isSeen(map, crate, outline)).toBe(true);
  });

  it("sees a stamp through paint at less than half opacity", () => {
    const { map, crate, outline } = crateUnder(paint(0, 1000, 0.4));

    expect(isSeen(map, crate, outline)).toBe(true);
  });

  it("sees a stamp where an eraser cut the paint over it", () => {
    const covering = paint(0, 1000);
    covering.marks.push({ id: newId(), pattern: null, shape: square(480, 520), softness: 0, opacity: 1 });
    const { map, crate, outline } = crateUnder(covering);

    expect(isSeen(map, crate, outline)).toBe(true);
  });

  it("does not see a stamp under a floor texture", () => {
    const floor = createFloorLayer("Floor");
    floor.areas.push({ id: newId(), pattern: "stone.jpg", scale: 1, shape: square(0, 1000) });
    const { map, crate, outline } = crateUnder(floor);

    expect(isSeen(map, crate, outline)).toBe(false);
  });

  it("does not see a stamp under a room's floor, but sees one in a room with no floor yet", () => {
    const rooms = (floor: boolean) => {
      const layer = createStructureLayer("Structures");
      const room = { id: newId(), shape: square(0, 1000), floor: floor ? { asset: "boards.jpg", scale: 1 } : null, entrance: false };
      layer.structures.push({ id: newId(), rooms: [room], wall: null, door: null, window: null, doors: [], windows: [] });
      return crateUnder(layer);
    };

    expect([rooms(true), rooms(false)].map((s) => isSeen(s.map, s.crate, s.outline))).toEqual([false, true]);
  });

  it("sees a stamp under a hidden or multiplied layer", () => {
    const hidden = { ...paint(0, 1000), visible: false };
    const multiplied = { ...paint(0, 1000), blendMode: "multiply" as const };

    expect([crateUnder(hidden), crateUnder(multiplied)].map((s) => isSeen(s.map, s.crate, s.outline))).toEqual([true, true]);
  });

  it("does not see a stamp faded below half", () => {
    const { map, crate, stamps, outline } = crateUnder();
    stamps.opacity = 0.6;
    crate.opacity = 0.6;

    expect(isSeen(map, crate, outline)).toBe(false);
  });
});

// A light-blocking wall of a path across the middle of the map, under the layers given.
function wallUnder(...above: Layer[]) {
  const map = createMap("Test", 10, 10, 100);
  const walls = createPathLayer("Walls");
  walls.paths.push({
    id: newId(),
    asset: "wall.png",
    points: [
      { x: 100, y: 500 },
      { x: 900, y: 500 },
    ],
    width: 50,
    smooth: false,
    closed: false,
    fadeEnds: false,
    blocksLight: true,
  });
  map.layers = [walls, ...above];
  return { map, walls };
}

describe("pathSolids", () => {
  it("blocks light along a path that blocks it", () => {
    const { map } = wallUnder();

    expect(pathSolids(map).length).toBeGreaterThan(0);
  });

  it("lets light through a path that does not block it", () => {
    const { map, walls } = wallUnder();
    walls.paths[0].blocksLight = false;

    expect(pathSolids(map)).toEqual([]);
  });

  it("blocks light only where the path comes out from under a floor", () => {
    const all = pathSolids(wallUnder().map).length;
    const covered = pathSolids(wallUnder(paint(0, 600)).map).length;

    expect(covered).toBeGreaterThan(0);
    expect(covered).toBeLessThan(all);
  });

  it("lets light through a hidden path layer", () => {
    const { map, walls } = wallUnder();
    walls.visible = false;

    expect(pathSolids(map)).toEqual([]);
  });
});
