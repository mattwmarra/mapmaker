import clipping from "polygon-clipping";
import type { Point } from "$lib/canvas/viewport";
import type { MapDocument, Shape } from "$lib/map/document";

export type ShapeKind = "rectangle" | "ellipse" | "polygon" | "lasso" | "corridor";

// Enough points that the flat edges of a curve stay under a map pixel deep at brush and room sizes.
const CURVE_POINTS = 96;
const FEET_PER_SQUARE = 5;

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

// A path clicked point by point, as wide as given. Each straight run reaches half the width past every bend, so
// square turns come out with square corners.
export function corridorShape(points: Point[], width: number): Shape {
  const half = width / 2;
  const runs = points.slice(1).map((to, i) => {
    const from = points[i];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const ux = (to.x - from.x) / length;
    const uy = (to.y - from.y) / length;
    const back = i > 0 ? half : 0;
    const ahead = i < points.length - 2 ? half : 0;
    const a = { x: from.x - ux * back, y: from.y - uy * back };
    const b = { x: to.x + ux * ahead, y: to.y + uy * ahead };
    const side = { x: -uy * half, y: ux * half };
    return polygonShape([
      { x: a.x + side.x, y: a.y + side.y },
      { x: b.x + side.x, y: b.y + side.y },
      { x: b.x - side.x, y: b.y - side.y },
      { x: a.x - side.x, y: a.y - side.y },
    ]);
  });
  return clipping.union(runs[0], ...runs.slice(1));
}

export function shapeBounds(shape: Shape) {
  const points = shape.flatMap((polygon) => polygon[0]);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

export function shapeCenter(shape: Shape): Point {
  const { minX, minY, maxX, maxY } = shapeBounds(shape);
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

// Every corner mapped to a new place, as a move, resize or turn does.
export function transformShape(shape: Shape, reshape: (p: Point) => Point): Shape {
  return shape.map((polygon) => polygon.map((ring) => ring.map(([x, y]) => pair(reshape({ x, y })))));
}

export const shapeRings = (shape: Shape): Point[][] => shape.flat().map((ring) => ring.map(([x, y]) => ({ x, y })));

export const mapShape = (map: MapDocument) => rectangleShape({ x: 0, y: 0 }, { x: map.width, y: map.height });

// Paint past the map's edge would never show in an export.
export function withinMap(shape: Shape, map: MapDocument): Shape {
  return clipping.intersection(shape, mapShape(map));
}

// Even-odd over every ring, so a point in a shape's hole is outside it.
export function shapeContains(shape: Shape, point: Point) {
  let crossings = 0;
  for (const ring of shape.flat()) {
    for (let i = 1; i < ring.length; i++) {
      const [x1, y1] = ring[i - 1];
      const [x2, y2] = ring[i];
      if (y1 > point.y !== y2 > point.y && point.x < x1 + ((point.y - y1) / (y2 - y1)) * (x2 - x1)) crossings++;
    }
  }
  return crossings % 2 === 1;
}

// Sizes in map pixels, read out in squares and in feet at the usual five feet a square, such as "6 × 4 sq (30 × 20 ft)".
export function sizeLabel(sizes: number[], cellSize: number) {
  const tenths = (n: number) => Math.round(n * 10) / 10;
  const squares = sizes.map((size) => tenths(size / cellSize));
  return `${squares.join(" × ")} sq (${squares.map((n) => tenths(n * FEET_PER_SQUARE)).join(" × ")} ft)`;
}

// A size typed while dragging, such as "30x20" in feet or "6x4sq" in squares, in map pixels. A lone number sets the
// width and leaves the height to the drag. A unit cut short, as "6x4s" on the way to "6x4sq", already counts.
export function typedSize(typed: string, cellSize: number) {
  const match = /^(\d*\.?\d+)\s*(?:x\s*(\d*\.?\d+)?)?\s*(sq?|ft?)?$/.exec(typed.trim().toLowerCase());
  if (!match) return null;
  const [, across, down, unit] = match;
  const pixels = (n: string) => (unit?.startsWith("s") ? Number(n) : Number(n) / FEET_PER_SQUARE) * cellSize;
  return { width: pixels(across), height: down ? pixels(down) : null };
}

// Squares and circles come from the same drag, with the shorter side stretched to match the longer.
export function squared(a: Point, b: Point): Point {
  const side = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  return { x: a.x + Math.sign(b.x - a.x) * side, y: a.y + Math.sign(b.y - a.y) * side };
}
