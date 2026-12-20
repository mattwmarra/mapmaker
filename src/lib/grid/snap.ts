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

// Snaps the box around the turned size, so a long table turned a quarter lies along the grid the other way.
export function snapTurned(point: Point, size: Size, rotation: number, cellSize: number): Point {
  const cos = Math.abs(Math.cos(rotation));
  const sin = Math.abs(Math.sin(rotation));
  const turned = { width: size.width * cos + size.height * sin, height: size.width * sin + size.height * cos };
  return snapPoint(point, turned, cellSize);
}
