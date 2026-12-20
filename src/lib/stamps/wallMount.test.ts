import { describe, expect, it } from "vitest";
import { createMap, newId } from "$lib/map/document";
import type { Segment } from "$lib/walls/walls";
import { createStamp } from "./stamp";
import { mountedOnNearest, mountingWalls, mountNear, mountOn, slideTo, type Mount } from "./wallMount";

const shelf = { width: 128, height: 32 };
const northWall: Segment = { x1: 0, y1: 0, x2: 512, y2: 0 };
const westWall: Segment = { x1: 0, y1: 0, x2: 0, y2: 512 };

// The way the bottom of the stamp's art points once turned. Adding zero turns a -0 into 0.
function facing(mount: Mount) {
  return { x: Math.round(-Math.sin(mount.rotation)) + 0, y: Math.round(Math.cos(mount.rotation)) + 0 };
}

describe("wall mounting", () => {
  it("puts the top edge on the wall and faces the side the pointer is on", () => {
    const below = mountOn(northWall, { x: 200, y: 50 }, shelf);
    expect(below).toMatchObject({ x: 200, y: 16 });
    expect(facing(below)).toEqual({ x: 0, y: 1 });

    const above = mountOn(northWall, { x: 200, y: -50 }, shelf);
    expect(above).toMatchObject({ x: 200, y: -16 });
    expect(facing(above)).toEqual({ x: 0, y: -1 });
  });

  it("turns a quarter to hang on an upright wall", () => {
    const mount = mountOn(westWall, { x: 40, y: 300 }, shelf);

    expect(mount.x).toBeCloseTo(16);
    expect(mount.y).toBeCloseTo(300);
    expect(facing(mount)).toEqual({ x: 1, y: 0 });
  });

  it("slides along the wall with the pointer but stops short of its ends", () => {
    expect(mountOn(northWall, { x: 300, y: 500 }, shelf).x).toBe(300);
    expect(mountOn(northWall, { x: -40, y: 10 }, shelf).x).toBe(64);
    expect(mountOn(northWall, { x: 900, y: 10 }, shelf).x).toBe(448);
  });

  it("slides to a snapped point without crossing the wall", () => {
    const mount = mountOn(northWall, { x: 200, y: 50 }, shelf);

    expect(slideTo(mount, { x: 256, y: -100 }, shelf)).toMatchObject({ x: 256, y: 16 });
  });

  it("centers on a wall too short for it", () => {
    expect(mountOn({ x1: 0, y1: 0, x2: 100, y2: 0 }, { x: 90, y: 10 }, shelf).x).toBe(50);
  });

  it("picks the nearest wall within reach and none beyond it", () => {
    expect(mountNear({ x: 30, y: 100 }, [northWall, westWall], shelf, 64)?.wall).toBe(westWall);
    expect(mountNear({ x: 300, y: 300 }, [northWall, westWall], shelf, 64)).toBeNull();
  });

  it("mounts on drawn walls but not across their doorways", () => {
    const map = createMap("Hall", 4, 4);
    map.walls = [{ id: newId(), points: [{ x: 0, y: 0 }, { x: 1024, y: 0 }], blocksLight: true }];
    map.doors = [{ id: newId(), x1: 256, y1: 0, x2: 512, y2: 0, open: false, blocksLight: true, secret: false, locked: false }];

    expect(mountingWalls(map)).toEqual([
      { x1: 0, y1: 0, x2: 256, y2: 0 },
      { x1: 512, y1: 0, x2: 1024, y2: 0 },
    ]);
  });

  it("hangs a placed stamp on the nearest wall however far off, snapped along it", () => {
    const map = createMap("Hall", 4, 4);
    map.walls = [{ id: newId(), points: [{ x: 0, y: 0 }, { x: 1024, y: 0 }], blocksLight: true }];
    const stamp = createStamp("shelf", { x: 300, y: 700 }, 1);

    expect(mountedOnNearest(map, [stamp], [shelf], false).get(stamp.id)).toMatchObject({ x: 300, y: 16, rotation: 0 });
    expect(mountedOnNearest(map, [stamp], [shelf], true).get(stamp.id)).toMatchObject({ x: 384, y: 16, rotation: 0 });
  });

  it("leaves a stamp where it is when the map has no walls", () => {
    const stamp = createStamp("shelf", { x: 300, y: 700 }, 1);

    expect(mountedOnNearest(createMap("Field", 4, 4), [stamp], [shelf], true).size).toBe(0);
  });
});
