import { describe, expect, it } from "vitest";
import { createMap, createPaintLayer, createWaterLayer, type PaintMark, type WaterBody } from "$lib/map/document";
import { rectangleShape } from "$lib/shapes/shapes";
import { terrainSquares } from "./terrainSquares";

const CELL = 100;

// From the first square's corner to the far corner of the last, in squares.
const squares = (fromColumn: number, fromRow: number, toColumn: number, toRow: number) =>
  rectangleShape({ x: fromColumn * CELL, y: fromRow * CELL }, { x: toColumn * CELL, y: toRow * CELL });

const box = (fromColumn: number, fromRow: number, toColumn: number, toRow: number) => [
  { x: fromColumn * CELL, y: fromRow * CELL },
  { x: toColumn * CELL, y: fromRow * CELL },
  { x: toColumn * CELL, y: toRow * CELL },
  { x: fromColumn * CELL, y: toRow * CELL },
];

function pond(body: Partial<WaterBody>): WaterBody {
  const look = { deep: "#1d4a52", shallow: "#5b9a8b", shore: 50, foam: false, ripples: false, pattern: null };
  return { id: "pond", shape: squares(0, 0, 2, 1), ...look, terrain: "difficult", ...body };
}

const mark = (shape: PaintMark["shape"], painted: boolean): PaintMark => ({
  id: crypto.randomUUID(),
  pattern: painted ? { asset: "mud.png", scale: 1 } : null,
  shape,
  softness: 0,
  opacity: 1,
});

describe("terrainSquares", () => {
  it("marks the squares whose centers a body of water covers", () => {
    const map = createMap("Cave", 4, 4, CELL);
    map.layers.push({ ...createWaterLayer("Water"), bodies: [pond({})] });

    expect(terrainSquares(map, [])).toEqual([
      { column: 0, row: 0, terrain: "difficult", cover: null },
      { column: 1, row: 0, terrain: "difficult", cover: null },
    ]);
  });

  it("leaves out hidden layers and water with no terrain", () => {
    const map = createMap("Cave", 4, 4, CELL);
    map.layers.push({ ...createWaterLayer("Water"), bodies: [pond({ terrain: null })] });
    map.layers.push({ ...createWaterLayer("Lava"), visible: false, bodies: [pond({ terrain: "hazard" })] });

    expect(terrainSquares(map, [])).toEqual([]);
  });

  it("takes the worst terrain where several overlap", () => {
    const map = createMap("Cave", 4, 4, CELL);
    map.layers.push({ ...createWaterLayer("Water"), bodies: [pond({})] });
    const boulder = { outline: box(1.1, 0, 1.9, 0.9), terrain: "blocks" as const, cover: "full" as const };

    expect(terrainSquares(map, [boulder])).toEqual([
      { column: 0, row: 0, terrain: "difficult", cover: null },
      { column: 1, row: 0, terrain: "blocks", cover: "full" },
    ]);
  });

  it("gives cover without terrain to the squares under a stamp", () => {
    const map = createMap("Cave", 4, 4, CELL);
    const wall = { outline: box(2, 2, 3, 4), terrain: null, cover: "half" as const };

    expect(terrainSquares(map, [wall])).toEqual([
      { column: 2, row: 2, terrain: null, cover: "half" },
      { column: 2, row: 3, terrain: null, cover: "half" },
    ]);
  });

  it("counts paint the layer's terrain covers, minus what was erased after it", () => {
    const map = createMap("Cave", 4, 4, CELL);
    const mud = { ...createPaintLayer("Mud"), terrain: "difficult" as const };
    mud.marks = [mark(squares(0, 0, 3, 1), true), mark(squares(1, 0, 2, 1), false)];
    map.layers.push(mud);

    expect(terrainSquares(map, []).map((s) => s.column)).toEqual([0, 2]);
  });
});
