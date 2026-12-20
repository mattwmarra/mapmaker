import type { Point } from "$lib/canvas/viewport";
import { layerShown, type MapDocument, type Path } from "$lib/map/document";
import { pathCovers } from "$lib/paths/path";
import { polygonShape, shapeBounds, shapeContains } from "$lib/shapes/shapes";
import type { Cover, Terrain } from "./traits";

// Where a stamp with traits lies on the map, from the outline of its image.
export interface StampFootprint {
  outline: Point[];
  terrain: Terrain | null;
  cover: Cover | null;
}

export interface TerrainSquare {
  column: number;
  row: number;
  terrain: Terrain | null;
  cover: Cover | null;
}

type Bounds = ReturnType<typeof shapeBounds>;

// Where several overlap, the worst terrain and the best cover count.
const terrainRank: Record<Terrain, number> = { difficult: 1, hazard: 2, blocks: 3 };
const coverRank: Record<Cover, number> = { half: 1, "three-quarters": 2, full: 3 };

// A smooth path can swing a little past its points, but never by its whole width.
function pathBounds(path: Path): Bounds {
  const xs = path.points.map((p) => p.x);
  const ys = path.points.map((p) => p.y);
  const pad = path.width;
  return { minX: Math.min(...xs) - pad, minY: Math.min(...ys) - pad, maxX: Math.max(...xs) + pad, maxY: Math.max(...ys) + pad };
}

// A square takes whatever lies at its center, so a rock that only clips its corner leaves it open ground.
export function terrainSquares(map: MapDocument, stamps: StampFootprint[]): TerrainSquare[] {
  const columns = Math.ceil(map.width / map.cellSize);
  const rows = Math.ceil(map.height / map.cellSize);
  const terrain: (Terrain | null)[] = new Array(columns * rows).fill(null);
  const cover: (Cover | null)[] = new Array(columns * rows).fill(null);

  function eachCenter(bounds: Bounds, visit: (square: number, center: Point) => void) {
    const first = (min: number) => Math.max(0, Math.ceil(min / map.cellSize - 0.5));
    const last = (max: number, count: number) => Math.min(count - 1, Math.floor(max / map.cellSize - 0.5));
    for (let row = first(bounds.minY); row <= last(bounds.maxY, rows); row++) {
      for (let column = first(bounds.minX); column <= last(bounds.maxX, columns); column++) {
        visit(row * columns + column, { x: (column + 0.5) * map.cellSize, y: (row + 0.5) * map.cellSize });
      }
    }
  }

  function addTerrain(square: number, next: Terrain) {
    const current = terrain[square];
    if (!current || terrainRank[next] > terrainRank[current]) terrain[square] = next;
  }

  function addCover(square: number, next: Cover) {
    const current = cover[square];
    if (!current || coverRank[next] > coverRank[current]) cover[square] = next;
  }

  for (const layer of map.layers) {
    if (!layerShown(map, layer)) continue;
    if (layer.kind === "paint" && layer.terrain) {
      // Marks are laid in order and one without a pattern erases those under it, so the last over a center decides.
      const painted = new Set<number>();
      for (const paint of layer.marks) {
        eachCenter(shapeBounds(paint.shape), (square, center) => {
          if (!shapeContains(paint.shape, center)) return;
          if (paint.pattern) painted.add(square);
          else painted.delete(square);
        });
      }
      for (const square of painted) addTerrain(square, layer.terrain);
    }
    if (layer.kind === "paths" && layer.terrain) {
      const next = layer.terrain;
      for (const path of layer.paths) {
        eachCenter(pathBounds(path), (square, center) => pathCovers(path, center) && addTerrain(square, next));
      }
    }
    if (layer.kind === "water") {
      for (const { shape, terrain: next } of layer.bodies) {
        if (next) eachCenter(shapeBounds(shape), (square, center) => shapeContains(shape, center) && addTerrain(square, next));
      }
    }
  }

  for (const stamp of stamps) {
    if (stamp.outline.length < 3) continue;
    const shape = polygonShape(stamp.outline);
    eachCenter(shapeBounds(shape), (square, center) => {
      if (!shapeContains(shape, center)) return;
      if (stamp.terrain) addTerrain(square, stamp.terrain);
      if (stamp.cover) addCover(square, stamp.cover);
    });
  }

  return terrain.flatMap((t, square) =>
    t || cover[square] ? [{ column: square % columns, row: Math.floor(square / columns), terrain: t, cover: cover[square] }] : [],
  );
}
