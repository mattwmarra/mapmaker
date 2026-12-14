import { describe, expect, it } from "vitest";
import { createStamp } from "$lib/stamps/stamp";
import { solidHull, stampOutline } from "./silhouette";

const pixels = {
  "#": [120, 90, 60, 255],
  "@": [0, 0, 0, 255],
  "s": [0, 0, 0, 200],
  ".": [0, 0, 0, 0],
};

// Rows of an image, as RGBA: # solid, @ opaque black ink, s soft black shadow and . clear.
const image = (rows: string[]) => ({
  rgba: rows.flatMap((row) => [...row].flatMap((c) => pixels[c as keyof typeof pixels])),
  width: rows[0].length,
  height: rows.length,
});

describe("solidHull", () => {
  it("outlines the solid pixels, centered on the image", () => {
    const { rgba, width, height } = image(["....", ".##.", ".##.", "...."]);

    const hull = solidHull(rgba, width, height);

    expect(hull).toHaveLength(4);
    expect(hull).toEqual(
      expect.arrayContaining([
        { x: -1, y: -1 },
        { x: -1, y: 1 },
        { x: 1, y: 1 },
        { x: 1, y: -1 },
      ]),
    );
  });

  it("wraps a concave shape in its convex outline", () => {
    const { rgba, width, height } = image(["#..", "#..", "###"]);

    expect(solidHull(rgba, width, height)).not.toContainEqual({ x: -0.5, y: 0.5 });
  });

  it("leaves out a soft drop shadow but keeps opaque black ink", () => {
    const { rgba, width, height } = image(["....", ".#@s", ".#@s", "ssss"]);

    const hull = solidHull(rgba, width, height);

    expect(hull).toHaveLength(4);
    expect(hull).toEqual(
      expect.arrayContaining([
        { x: -1, y: -1 },
        { x: 1, y: -1 },
        { x: 1, y: 1 },
        { x: -1, y: 1 },
      ]),
    );
  });

  it("has no outline for a clear image", () => {
    const { rgba, width, height } = image(["..", ".."]);

    expect(solidHull(rgba, width, height)).toEqual([]);
  });
});

describe("stampOutline", () => {
  it("scales, flips, turns and moves the outline with the stamp", () => {
    const stamp = { ...createStamp("crate.png", { x: 100, y: 50 }, 2), flipX: true, rotation: Math.PI / 2 };

    const [corner] = stampOutline([{ x: 10, y: 5 }], stamp);

    expect(corner.x).toBeCloseTo(90);
    expect(corner.y).toBeCloseTo(30);
  });
});
