import { distanceToSegment } from "$lib/canvas/geometry";
import type { Point } from "$lib/canvas/viewport";
import type { Shape } from "$lib/map/document";
import { shapeBounds, shapeCenter, shapeContains } from "$lib/shapes/shapes";
import type { Segment } from "$lib/walls/walls";

// How far a point is from the nearest edge, which is how big a token standing there can be.
export function clearance(point: Point, edges: Segment[]) {
  return Math.min(...edges.map((e) => distanceToSegment(point, { x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 })));
}

// Points inside the shape on a grid of the step, lined up with the map's squares so a square's middle is among them.
export function insidePoints(shape: Shape, step: number) {
  const { minX, minY, maxX, maxY } = shapeBounds(shape);
  const points: { point: Point; column: number; row: number }[] = [];
  for (let row = Math.ceil(minY / step); row * step <= maxY; row++) {
    for (let column = Math.ceil(minX / step); column * step <= maxX; column++) {
      const point = { x: column * step, y: row * step };
      if (shapeContains(shape, point)) points.push({ point, column, row });
    }
  }
  return points;
}

// The point inside the shape furthest from its edges, roughly, where a marker for it reads best. An L-shaped room's
// middle can lie outside it.
export function innerPoint(shape: Shape, edges: Segment[], step: number): Point {
  let best: { point: Point; room: number } | null = null;
  for (const { point } of insidePoints(shape, step)) {
    const room = clearance(point, edges);
    if (!best || room > best.room) best = { point, room };
  }
  return best?.point ?? shapeCenter(shape);
}

const ringArea = (ring: [number, number][]) =>
  ring.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = ring[(i + 1) % ring.length];
    return sum + x * nextY - nextX * y;
  }, 0) / 2;

// Outlines less their holes.
export function shapeArea(shape: Shape) {
  return shape.reduce(
    (sum, [outline, ...holes]) => sum + Math.abs(ringArea(outline)) - holes.reduce((h, r) => h + Math.abs(ringArea(r)), 0),
    0,
  );
}

export function crosses(a: Segment, b: Segment) {
  const side = (s: Segment, x: number, y: number) => (s.x2 - s.x1) * (y - s.y1) - (s.y2 - s.y1) * (x - s.x1);
  const a1 = side(a, b.x1, b.y1);
  const a2 = side(a, b.x2, b.y2);
  const b1 = side(b, a.x1, a.y1);
  const b2 = side(b, a.x2, a.y2);
  // Touching counts, so a ray through the corner where two walls meet is stopped.
  return a1 * a2 <= 0 && b1 * b2 <= 0 && !(a1 === 0 && a2 === 0);
}
