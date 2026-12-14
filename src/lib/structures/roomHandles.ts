import type { Point } from "$lib/canvas/viewport";
import type { Shape } from "$lib/map/document";
import type { shapeBounds } from "$lib/shapes/shapes";

type Bounds = ReturnType<typeof shapeBounds>;

// Where a handle sits on a room's bounds, from 0 at the left or top to 1 at the right or bottom.
export interface Handle {
  u: number;
  v: number;
}

export const cornerHandles: Handle[] = [
  { u: 0, v: 0 },
  { u: 1, v: 0 },
  { u: 1, v: 1 },
  { u: 0, v: 1 },
];
const sides: Handle[] = [
  { u: 0.5, v: 0 },
  { u: 1, v: 0.5 },
  { u: 0.5, v: 1 },
  { u: 0, v: 0.5 },
];

export function isRectangle(shape: Shape) {
  if (shape.length !== 1 || shape[0].length !== 1 || shape[0][0].length !== 5) return false;
  const ring = shape[0][0];
  return ring.slice(1).every(([x, y], i) => x === ring[i][0] || y === ring[i][1]);
}

// Rectangles stretch from any corner or side. Other shapes only scale evenly from a corner, so a round room stays round.
export const handlesFor = (shape: Shape) => (isRectangle(shape) ? [...cornerHandles, ...sides] : cornerHandles);

export const handlePoint = (bounds: Bounds, handle: Handle) => ({
  x: bounds.minX + (bounds.maxX - bounds.minX) * handle.u,
  y: bounds.minY + (bounds.maxY - bounds.minY) * handle.v,
});

export function resizeCursor(handle: Handle) {
  if (handle.u === 0.5) return "ns-resize";
  if (handle.v === 0.5) return "ew-resize";
  return handle.u === handle.v ? "nwse-resize" : "nesw-resize";
}

// How a drag on a handle maps the room's points: the corner or side under the handle follows the pointer and the
// opposite one stays put. The room never shrinks below the smallest size, so it cannot be turned inside out.
export function resizing(bounds: Bounds, handle: Handle, to: Point, even: boolean, smallest: number) {
  const anchor = handlePoint(bounds, { u: 1 - handle.u, v: 1 - handle.v });
  const stretch = (at: number, size: number, pointer: number, fixed: number) =>
    at === 0.5 ? 1 : Math.max(smallest, (pointer - fixed) * (at === 1 ? 1 : -1)) / size;
  let sx = stretch(handle.u, bounds.maxX - bounds.minX, to.x, anchor.x);
  let sy = stretch(handle.v, bounds.maxY - bounds.minY, to.y, anchor.y);
  if (even) sx = sy = Math.max(sx, sy);
  return (p: Point) => ({ x: anchor.x + (p.x - anchor.x) * sx, y: anchor.y + (p.y - anchor.y) * sy });
}
