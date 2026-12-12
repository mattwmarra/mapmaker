import type { Point } from "$lib/canvas/viewport";

export interface Size {
  width: number;
  height: number;
}

// Odd footprints center in a square and even ones on a grid line, so the asset's edges land on grid lines.
function snapAxis(value: number, extent: number, cellSize: number) {
  const cells = Math.max(1, Math.round(extent / cellSize));
  const offset = cells % 2 === 0 ? 0 : cellSize / 2;
  return Math.round((value - offset) / cellSize) * cellSize + offset;
}

export function snapPoint(point: Point, size: Size, cellSize: number): Point {
  return { x: snapAxis(point.x, size.width, cellSize), y: snapAxis(point.y, size.height, cellSize) };
}
