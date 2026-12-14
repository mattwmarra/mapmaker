import { describe, expect, it } from "vitest";
import { createStamp } from "$lib/stamps/stamp";
import { duplicated, mirrored, moved, pointMap, QUARTER_TURN, rotated, scaled, sizeFactor, snapAngle } from "./transform";

function stampAt(x: number, y: number) {
  return createStamp("tree.png", { x, y }, 1);
}

describe("stamp transforms", () => {
  it("duplicates stamps under new ids at an offset", () => {
    const a = stampAt(10, 10);

    const [copy] = duplicated([a], { x: 50, y: 50 });

    expect(copy.id).not.toBe(a.id);
    expect(copy).toEqual({ ...a, id: copy.id, x: 60, y: 60 });
  });

  it("moves every stamp by the same offset", () => {
    const a = stampAt(10, 10);

    expect(moved([a], { x: 5, y: -3 }).get(a.id)).toEqual({ x: 15, y: 7 });
  });

  it("scales a group away from its center", () => {
    const a = stampAt(0, 0);
    const b = stampAt(100, 0);

    const changes = scaled([a, b], { x: 50, y: 0 }, 2);

    expect(changes.get(a.id)).toEqual({ x: -50, y: 0, scale: 2 });
    expect(changes.get(b.id)).toEqual({ x: 150, y: 0, scale: 2 });
  });

  it("never scales a stamp down to nothing or inside out", () => {
    const a = stampAt(0, 0);

    expect(scaled([a], { x: 0, y: 0 }, -3).get(a.id)?.scale).toBeGreaterThan(0);
  });

  it("swings a group around its center when rotating", () => {
    const a = stampAt(100, 0);

    const change = rotated([a], { x: 0, y: 0 }, Math.PI / 2).get(a.id);

    expect(change?.x).toBeCloseTo(0);
    expect(change?.y).toBeCloseTo(100);
    expect(change?.rotation).toBeCloseTo(Math.PI / 2);
  });

  it("mirrors a group across its middle and reverses rotation", () => {
    const left = { ...stampAt(0, 0), rotation: 0.3 };
    const right = stampAt(100, 0);

    const changes = mirrored([left, right]);

    expect(changes.get(left.id)).toEqual({ x: 100, rotation: -0.3, flipX: true });
    expect(changes.get(right.id)?.x).toBe(0);
  });

  it("snaps rotation to 15 degree steps", () => {
    expect(snapAngle((22 * Math.PI) / 180)).toBeCloseTo((15 * Math.PI) / 180);
  });

  it("snaps rotation to quarter turns", () => {
    expect(snapAngle((50 * Math.PI) / 180, QUARTER_TURN)).toBeCloseTo(Math.PI / 2);
  });
});

describe("point mappings", () => {
  it("turns a point about the center", () => {
    const p = pointMap({ kind: "rotate", center: { x: 0, y: 0 }, angle: Math.PI / 2 }, 0)({ x: 100, y: 0 });

    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(100);
  });

  it("mirrors a point across the middle given", () => {
    expect(pointMap({ kind: "flip" }, 50)({ x: 0, y: 7 })).toEqual({ x: 100, y: 7 });
  });

  it("grows sizes only with a scale", () => {
    expect(sizeFactor({ kind: "scale", center: { x: 0, y: 0 }, factor: 3 })).toBe(3);
    expect(sizeFactor({ kind: "move", offset: { x: 10, y: 0 } })).toBe(1);
  });
});
