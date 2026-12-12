import { describe, expect, it } from "vitest";
import { nearestWholeSquareSize, wholeSquareSizes } from "./wholeSquares";

describe("wholeSquareSizes", () => {
  it("lists only sizes that divide both sides of the map", () => {
    expect(wholeSquareSizes(7680, 5120, 16, 1024)).toEqual([16, 20, 32, 40, 64, 80, 128, 160, 256, 320, 512, 640]);
  });

  it("is empty when no size in range fits both sides", () => {
    expect(wholeSquareSizes(7681, 5120, 16, 1024)).toEqual([]);
  });
});

describe("nearestWholeSquareSize", () => {
  const sizes = [64, 128, 256, 512];

  it("picks the closest size by ratio", () => {
    expect(nearestWholeSquareSize(300, sizes)).toBe(256);
    expect(nearestWholeSquareSize(370, sizes)).toBe(512);
  });

  it("keeps the size when nothing fits", () => {
    expect(nearestWholeSquareSize(300, [])).toBe(300);
  });
});
