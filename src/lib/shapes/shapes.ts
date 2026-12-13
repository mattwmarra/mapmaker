import clipping from "polygon-clipping";
import type { Point } from "$lib/canvas/viewport";
import type { MapDocument, Shape } from "$lib/map/document";

export type ShapeKind = "rectangle" | "ellipse" | "polygon" | "lasso";

// Enough points that the flat edges of a curve stay under a map pixel deep at brush and room sizes.
const CURVE_POINTS = 96;

const pair = (p: Point): [number, number] => [p.x, p.y];

export function polygonShape(points: Point[]): Shape {
  return [[[...points, points[0]].map(pair)]];
}

export function rectangleShape(a: Point, b: Point): Shape {
  return polygonShape([a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }]);
}

// Drawn corner to corner, like the rectangle, rather than from the center out.
export function ellipseShape(a: Point, b: Point): Shape {
  const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const rx = Math.abs(b.x - a.x) / 2;
  const ry = Math.abs(b.y - a.y) / 2;
  return polygonShape(
    Array.from({ length: CURVE_POINTS }, (_, i) => {
      const angle = (i / CURVE_POINTS) * Math.PI * 2;
      return { x: center.x + Math.cos(angle) * rx, y: center.y + Math.sin(angle) * ry };
    }),
  );
}

// The ground a round brush covers moving from a to b: a circle at each end, joined by straight sides.
export function capsuleShape(a: Point, b: Point, radius: number): Shape {
  const heading = Math.atan2(b.y - a.y, b.x - a.x);
  const half = CURVE_POINTS / 2;
  const arc = (center: Point, from: number) =>
    Array.from({ length: half + 1 }, (_, i) => {
      const angle = from + (i / half) * Math.PI;
      return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
    });
  return polygonShape([...arc(b, heading - Math.PI / 2), ...arc(a, heading + Math.PI / 2)]);
}

export function shapeBounds(shape: Shape) {
  const points = shape.flatMap((polygon) => polygon[0]);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

// Paint past the map's edge would never show in an export.
export function withinMap(shape: Shape, map: MapDocument): Shape {
  const { width: w, height: h } = map;
  return clipping.intersection(shape, [
    [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
      [0, 0],
    ],
  ]);
}

// Squares and circles come from the same drag, with the shorter side stretched to match the longer.
export function squared(a: Point, b: Point): Point {
  const side = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  return { x: a.x + Math.sign(b.x - a.x) * side, y: a.y + Math.sign(b.y - a.y) * side };
}
