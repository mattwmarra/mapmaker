import { distanceToSegment } from "$lib/canvas/geometry";
import type { Point } from "$lib/canvas/viewport";
import { newId, type Door, type MapDocument, type Wall } from "$lib/map/document";

export type WallKind = "wall" | "door";

// What the next wall or door drawn gets.
export interface WallSettings {
  drawing: WallKind;
  blocksLight: boolean;
}

export interface Picked {
  kind: WallKind;
  id: string;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export const samePoint = (a: Point, b: Point) => distance(a, b) < 0.5;
export const doorEnds = (door: Segment): [Point, Point] => [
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

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

// How far, in map pixels, a door's ends may sit off a wall and still count as being in it.
const IN_WALL = 1;

// Every straight stretch of the walls, with the openings where doors sit cut out, since a door replaces the wall it is
// drawn in. Whether the doors themselves block is up to the caller.
export function wallEdges(walls: Wall[], doors: Door[]): Segment[] {
  return walls.flatMap((w) => w.points.slice(1).flatMap((p, i) => cutOpenings(w.points[i], p, doors)));
}

export function cutOpenings(a: Point, b: Point, doors: Segment[]): Segment[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return [];
  const offWall = (p: Point) => Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / length;
  const along = (p: Point) => ((p.x - a.x) * dx + (p.y - a.y) * dy) / (length * length);
  const gaps = doors
    .map(doorEnds)
    .filter(([p, q]) => offWall(p) <= IN_WALL && offWall(q) <= IN_WALL)
    .map(([p, q]) => [Math.max(0, Math.min(along(p), along(q))), Math.min(1, Math.max(along(p), along(q)))])
    // A door further along the same line, past this wall's ends, leaves it whole.
    .filter(([start, end]) => start < end)
    .sort((g, h) => g[0] - h[0]);
  const pieces: [number, number][] = [];
  let from = 0;
  for (const [start, end] of gaps) {
    if (start > from) pieces.push([from, start]);
    from = Math.max(from, end);
  }
  if (from < 1) pieces.push([from, 1]);
  // Snapped door ends leave slivers from rounding, too short to matter.
  return pieces
    .filter(([start, end]) => (end - start) * length > 0.5)
    .map(([start, end]) => ({ x1: a.x + dx * start, y1: a.y + dy * start, x2: a.x + dx * end, y2: a.y + dy * end }));
}

// A line broken into dashes about the length given, with gaps as long between them, starting and ending on a dash.
export function dashes(line: Segment, dash: number): Segment[] {
  const count = Math.max(1, Math.round((Math.hypot(line.x2 - line.x1, line.y2 - line.y1) / dash + 1) / 2));
  const pieces = 2 * count - 1;
  const at = (t: number) => ({ x: line.x1 + (line.x2 - line.x1) * t, y: line.y1 + (line.y2 - line.y1) * t });
  return Array.from({ length: count }, (_, i) => {
    const [from, to] = [at((2 * i) / pieces), at((2 * i + 1) / pieces)];
    return { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
  });
}

// Closed walls around the outlines of stamps that block light, for a virtual tabletop to block sight with. They let
// light through, since the stamps already cast their own shadows here.
export function outlineWalls(outlines: Point[][]): Wall[] {
  return outlines.filter((o) => o.length >= 3).map((o) => ({ id: newId(), points: [...o, o[0]], blocksLight: false }));
}

// Drops repeated clicks on the same spot, which a double-click to finish always leaves behind.
export function cleanWallPoints(points: Point[]) {
  return points.filter((p, i) => i === 0 || !samePoint(p, points[i - 1]));
}
