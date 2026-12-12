import { describe, expect, it } from "vitest";
import { createMap } from "$lib/map/document";
import { exportSize, imageTiles } from "./exportMap";

describe("exportSize", () => {
  it("scales the map to the chosen pixels per square", () => {
    expect(exportSize(createMap("Crypt", 30, 20, 256), 128)).toEqual({ scale: 0.5, width: 3840, height: 2560 });
  });
});

describe("imageTiles", () => {
  it("covers the image with full tiles and narrower ones at the right and bottom edges", () => {
    expect(imageTiles(250, 120, 100)).toEqual([
      { x: 0, y: 0, width: 100, height: 100 },
      { x: 100, y: 0, width: 100, height: 100 },
      { x: 200, y: 0, width: 50, height: 100 },
      { x: 0, y: 100, width: 100, height: 20 },
      { x: 100, y: 100, width: 100, height: 20 },
      { x: 200, y: 100, width: 50, height: 20 },
    ]);
  });
});
