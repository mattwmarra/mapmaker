import type { Point } from "$lib/canvas/viewport";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function rectBetween(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

// Compares against the shape's bounding box, which is close enough for picking stamps with a drag.
export function rectTouches(rect: Rect, corners: Point[]) {
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  return (
    Math.min(...xs) <= rect.x + rect.width &&
    Math.max(...xs) >= rect.x &&
    Math.min(...ys) <= rect.y + rect.height &&
    Math.max(...ys) >= rect.y
  );
}
