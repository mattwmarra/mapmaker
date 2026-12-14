import { describe, expect, it } from "vitest";
import { solidHull } from "./silhouette";

// Rows of an image, # solid and . clear.
const image = (rows: string[]) => ({
  alpha: rows.flatMap((row) => [...row].map((c) => (c === "#" ? 255 : 0))),
  width: rows[0].length,
  height: rows.length,
});

describe("solidHull", () => {
  it("outlines the solid pixels, centered on the image", () => {
    const { alpha, width, height } = image(["....", ".##.", ".##.", "...."]);

    const hull = solidHull(alpha, width, height);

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
    const { alpha, width, height } = image(["#..", "#..", "###"]);

    expect(solidHull(alpha, width, height)).not.toContainEqual({ x: -0.5, y: 0.5 });
  });

  it("has no outline for a clear image", () => {
    const { alpha, width, height } = image(["..", ".."]);

    expect(solidHull(alpha, width, height)).toEqual([]);
  });
});
