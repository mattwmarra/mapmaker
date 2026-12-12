import { distanceToSegment } from "$lib/canvas/geometry";
import type { Point } from "$lib/canvas/viewport";
import type { Door, MapDocument, Wall } from "$lib/map/document";

export type WallKind = "wall" | "door";

export interface Picked {
  kind: WallKind;
  id: string;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export const samePoint = (a: Point, b: Point) => distance(a, b) < 0.5;
export const doorEnds = (door: Door): [Point, Point] => [
  { x: door.x1, y: door.y1 },
  { x: door.x2, y: door.y2 },
];
export const isClosed = (wall: Wall) => wall.points.length > 2 && samePoint(wall.points[0], wall.points.at(-1)!);

// Existing points come first, so a new wall joins an old one exactly; otherwise it lands on a grid corner.
export function snapWallPoint(point: Point, map: MapDocument, reach: number, snapToGrid: boolean, ignoreId?: string) {
  const points = [
    ...map.walls.filter((w) => w.id !== ignoreId).flatMap((w) => w.points),
    ...map.doors.filter((d) => d.id !== ignoreId).flatMap(doorEnds),
  ];
  let nearest: Point | null = null;
  for (const p of points) {
    if (distance(p, point) <= reach && (!nearest || distance(p, point) < distance(nearest, point))) nearest = p;
  }
  if (nearest) return { ...nearest };
  if (!snapToGrid) return point;
  const cell = map.cellSize;
  return { x: Math.round(point.x / cell) * cell, y: Math.round(point.y / cell) * cell };
}

// Doors sit on top of walls, so they are picked first.
export function wallOrDoorAt(map: MapDocument, point: Point, reach: number): Picked | null {
  const door = map.doors.findLast((d) => distanceToSegment(point, ...doorEnds(d)) <= reach);
  if (door) return { kind: "door", id: door.id };
  const wall = map.walls.findLast((w) => w.points.some((p, i) => i > 0 && distanceToSegment(point, w.points[i - 1], p) <= reach));
  return wall ? { kind: "wall", id: wall.id } : null;
}

// Drops repeated clicks on the same spot, which a double-click to finish always leaves behind.
export function cleanWallPoints(points: Point[]) {
  return points.filter((p, i) => i === 0 || !samePoint(p, points[i - 1]));
}
