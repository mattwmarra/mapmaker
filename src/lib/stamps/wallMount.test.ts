import { describe, expect, it } from "vitest";
import { createMap, newId } from "$lib/map/document";
import { noTraits } from "$lib/traits/traits";
import { createStamp } from "./stamp";
import { hangMoved, mountedOnNearest, mountingWalls, mountNear, mountOn, slideTo, type Mount, type MountWall } from "./wallMount";

// Drawn upright, with the wall along its right edge.
const shelf = { width: 32, height: 128 };
const northWall: MountWall = { x1: 0, y1: 0, x2: 512, y2: 0, thickness: 0 };
const westWall: MountWall = { x1: 0, y1: 0, x2: 0, y2: 512, thickness: 0 };

// The way the stamp's left edge points once turned, away from the wall. Adding zero turns a -0 into 0.
function facing(mount: Pick<Mount, "rotation">) {
  return { x: Math.round(-Math.cos(mount.rotation)) + 0, y: Math.round(-Math.sin(mount.rotation)) + 0 };
}

describe("wall mounting", () => {
  it("puts the right edge on the wall and faces the side the pointer is on", () => {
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
    expect(mountOn({ x1: 0, y1: 0, x2: 100, y2: 0, thickness: 0 }, { x: 90, y: 10 }, shelf).x).toBe(50);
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
      { x1: 0, y1: 0, x2: 256, y2: 0, thickness: 0 },
      { x1: 512, y1: 0, x2: 1024, y2: 0, thickness: 0 },
    ]);
  });

  it("hangs a placed stamp on the nearest wall however far off, snapped along it", () => {
    const map = createMap("Hall", 4, 4);
    map.walls = [{ id: newId(), points: [{ x: 0, y: 0 }, { x: 1024, y: 0 }], blocksLight: true }];
    const stamp = createStamp("shelf", { x: 300, y: 700 }, 1);

    expect(mountedOnNearest(map, [stamp], [shelf], false).get(stamp.id)).toMatchObject({ x: 300, y: 16, rotation: -Math.PI / 2 });
    expect(mountedOnNearest(map, [stamp], [shelf], true).get(stamp.id)).toMatchObject({ x: 384, y: 16, rotation: -Math.PI / 2 });
  });

  it("leaves a stamp where it is when the map has no walls", () => {
    const stamp = createStamp("shelf", { x: 300, y: 700 }, 1);

    expect(mountedOnNearest(createMap("Field", 4, 4), [stamp], [shelf], true).size).toBe(0);
  });

  it("sits flush against the face of a thick wall", () => {
    expect(mountOn({ ...northWall, thickness: 20 }, { x: 200, y: 50 }, shelf)).toMatchObject({ x: 200, y: 26 });
  });

  it("hangs a wall-mounted stamp dragged near a wall on it, turned to face away, and moves others as dragged", () => {
    const map = createMap("Hall", 4, 4);
    map.traits.sconce = { ...noTraits(), wallMounted: true };
    const sconce = createStamp("sconce", { x: 300, y: 300 }, 1);
    const crate = createStamp("crate", { x: 300, y: 300 }, 1);
    const moves = new Map([sconce, crate].map((s) => [s.id, { x: 40, y: 300 }]));

    const hung = hangMoved(map, [westWall], [sconce, crate], moves, () => shelf);

    expect(hung.get(sconce.id)).toMatchObject({ x: 16, y: 300 });
    expect(facing({ rotation: hung.get(sconce.id)!.rotation! })).toEqual({ x: 1, y: 0 });
    expect(hung.get(crate.id)).toEqual({ x: 40, y: 300 });
  });
});
