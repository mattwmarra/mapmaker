import clipping from "polygon-clipping";
import { distanceToSegment } from "$lib/canvas/geometry";
import type { Point } from "$lib/canvas/viewport";
import {
  layerShown,
  newId,
  type Door,
  type Look,
  type MapDocument,
  type Room,
  type Shape,
  type Structure,
  type StructureDoor,
  type StructureWindow,
} from "$lib/map/document";
import { shapeContains, transformShape, withinMap } from "$lib/shapes/shapes";
import { cutOpenings, samePoint, type Segment } from "$lib/walls/walls";

// How far, in map pixels, a point may sit off a line and still count as on it.
const ON_LINE = 0.5;
// Shorter overlaps, in map pixels, are corners touching or rounding left over from clipping, not shared walls.
const MIN_WALL = 1;
// The most, in radians, a curve turns at each corner. A drawn ellipse turns under 0.07 at each of its sides.
const MAX_CURVE_TURN = 0.35;

const start = (s: Segment) => ({ x: s.x1, y: s.y1 });
const end = (s: Segment) => ({ x: s.x2, y: s.y2 });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const length = (s: Segment) => distance(start(s), end(s));

function piece(s: Segment, from: number, to: number): Segment {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  return { x1: s.x1 + dx * from, y1: s.y1 + dy * from, x2: s.x1 + dx * to, y2: s.y1 + dy * to };
}

export function edges(shape: Shape): Segment[] {
  return shape.flatMap((polygon) =>
    polygon.flatMap((ring) => ring.slice(1).map(([x2, y2], i) => ({ x1: ring[i][0], y1: ring[i][1], x2, y2 }))),
  );
}

// Where b's ends fall along a, from 0 at a's start to 1 at its end, when b lies on the same line.
function along(a: Segment, b: Segment): [number, number] | null {
  const dx = a.x2 - a.x1;
  const dy = a.y2 - a.y1;
  const size = Math.hypot(dx, dy);
  if (size === 0) return null;
  const offLine = (x: number, y: number) => Math.abs((x - a.x1) * dy - (y - a.y1) * dx) / size;
  if (offLine(b.x1, b.y1) > ON_LINE || offLine(b.x2, b.y2) > ON_LINE) return null;
  const at = (x: number, y: number) => ((x - a.x1) * dx + (y - a.y1) * dy) / (size * size);
  return [at(b.x1, b.y1), at(b.x2, b.y2)];
}

function overlap(a: Segment, b: Segment): Segment | null {
  const ends = along(a, b);
  if (!ends) return null;
  const from = Math.max(0, Math.min(...ends));
  const to = Math.min(1, Math.max(...ends));
  return (to - from) * length(a) >= MIN_WALL ? piece(a, from, to) : null;
}

// The same stretch of wall, whichever room it came from and whichever way that room ran around it.
const wallKey = (s: Segment) =>
  [start(s), end(s)]
    .map((p) => `${Math.round(p.x)},${Math.round(p.y)}`)
    .sort()
    .join(" ");

// Every room edge, split wherever another edge on the same line starts or stops, so the stretch two rooms share comes
// out as the same piece from both and is kept once.
export function wallLines(structure: Structure): Segment[] {
  const all = structure.rooms.flatMap((room) => edges(room.shape));
  const pieces = new Map<string, Segment>();
  for (const edge of all) {
    const cuts = all.flatMap((other) => (other === edge ? [] : (along(edge, other) ?? []))).filter((t) => t > 0 && t < 1);
    const stops = [0, ...cuts.sort((a, b) => a - b), 1];
    for (let i = 1; i < stops.length; i++) {
      const wall = piece(edge, stops[i - 1], stops[i]);
      if (length(wall) >= MIN_WALL) pieces.set(wallKey(wall), wall);
    }
  }
  return [...pieces.values()];
}

// Whether a stretch of wall lies under an opening that crosses the short sides of a curve: between its ends and no
// further from it than the curve bulges. One running out from an end, such as the next wall at a corner, is not.
function underOpening(wall: Segment, opening: Segment) {
  const span = length(opening);
  const dx = opening.x2 - opening.x1;
  const dy = opening.y2 - opening.y1;
  const at = (p: Point) => ((p.x - opening.x1) * dx + (p.y - opening.y1) * dy) / (span * span);
  const between = (p: Point) => at(p) > -ON_LINE / span && at(p) < 1 + ON_LINE / span;
  const inside = (p: Point) => between(p) && distanceToSegment(p, start(opening), end(opening)) <= span / 4;
  const middle = at(midpoint(wall));
  return inside(start(wall)) && inside(end(wall)) && middle > 0 && middle < 1;
}

// How thick a structure's walls are drawn: their art's height at the art's scale, or a quarter square when plain.
export function wallThickness(look: Look | null, art: { height: number } | null, cellSize: number) {
  return look && art ? art.height * look.scale : cellSize / 4;
}

// The walls as drawn and as they block sight: the wall lines less the openings doors and windows sit in.
export function wallSegments(structure: Structure): Segment[] {
  const lines = wallLines(structure);
  const openings = [...structure.doors, ...structure.windows];
  const acrossCurves = openings.filter((o) => !lines.some((wall) => along(wall, o)));
  return lines
    .flatMap((wall) => cutOpenings(start(wall), end(wall), openings))
    .filter((wall) => !acrossCurves.some((o) => underOpening(wall, o)));
}

// A door or window still sits in a wall when both its ends are on one and its middle runs along it, near enough to
// allow for one across a curve.
function inWall(opening: Segment, walls: Segment[]) {
  const near = (p: Point, reach: number) => walls.some((w) => distanceToSegment(p, start(w), end(w)) <= reach);
  return near(start(opening), ON_LINE) && near(end(opening), ON_LINE) && near(midpoint(opening), length(opening) / 8);
}

// Changing the rooms can take away the walls doors and windows sat in, and a door left standing alone would still block
// light and export as a portal.
export function withRooms(structure: Structure, rooms: Room[]): Structure {
  const walls = wallLines({ ...structure, rooms });
  const kept = <T extends Segment>(openings: T[]) => openings.filter((o) => inWall(o, walls));
  return { ...structure, rooms, doors: kept(structure.doors), windows: kept(structure.windows) };
}

const nearestWall = (walls: Segment[], point: Point) => {
  const away = (w: Segment) => distanceToSegment(point, start(w), end(w));
  return walls.reduce((best, w) => (away(w) < away(best) ? w : best));
};

// Rooms moved or resized point by point. They give way to the rooms around them, and the doors and windows in their
// walls go with them, fitted back into the new walls or dropped where there is no longer space. Null when one of them
// has no space left.
export function reshapeRooms(
  structures: Structure[],
  roomIds: string[],
  reshape: (p: Point) => Point,
  map: MapDocument,
): Structure[] | null {
  const moving = (room: Room) => roomIds.includes(room.id);
  const others = structures.map((s) => ({ ...s, rooms: s.rooms.filter((r) => !moving(r)) }));
  const shapes = new Map<Room, Shape>();
  for (const room of structures.flatMap((s) => s.rooms.filter(moving))) {
    const shape = freeShape(others, withinMap(transformShape(room.shape, reshape), map));
    if (shape.length === 0) return null;
    shapes.set(room, shape);
  }
  return structures.map((structure) => {
    if (!structure.rooms.some(moving)) return structure;
    const rooms = structure.rooms.map((r) => ({ ...r, shape: shapes.get(r) ?? r.shape }));
    const sides = structure.rooms.filter(moving).flatMap((r) => edges(r.shape));
    const staying = structure.rooms.filter((r) => !moving(r)).flatMap((r) => edges(r.shape));
    const walls = wallLines({ ...structure, rooms });
    // A door between a reshaped room and one left where it is stays put, so it still joins the two.
    const fit = <T extends Segment>(opening: T): T[] => {
      if (!inWall(opening, sides) || inWall(opening, staying)) return [opening];
      const at = reshape(midpoint(opening));
      const wall = nearestWall(walls, at);
      const near = distanceToSegment(at, start(wall), end(wall)) <= length(opening) / 8;
      const fitted = near && openingAlong(walls, wall, at, length(opening), map.cellSize);
      return fitted ? [{ ...opening, ...fitted }] : [];
    };
    return withRooms({ ...structure, doors: structure.doors.flatMap(fit), windows: structure.windows.flatMap(fit) }, rooms);
  });
}

// A door or window slid along the wall it sits in, centered as near the point as the wall allows. One that would not
// fit stays where it was.
export function slideOpening(structure: Structure, openingId: string, to: Point, cellSize: number): Structure {
  const walls = wallLines(structure);
  const slide = <T extends Segment & { id: string }>(opening: T): T => {
    if (opening.id !== openingId) return opening;
    const fitted = openingAlong(walls, nearestWall(walls, midpoint(opening)), to, length(opening), cellSize);
    return fitted ? { ...opening, ...fitted } : opening;
  };
  return { ...structure, doors: structure.doors.map(slide), windows: structure.windows.map(slide) };
}

// A new room gives way to the rooms already on the layer, so drawing over a structure extends it around its rooms.
export function freeShape(structures: Structure[], shape: Shape): Shape {
  const rooms = structures.flatMap((s) => s.rooms.map((room) => room.shape));
  return rooms.length > 0 ? clipping.difference(shape, ...rooms) : shape;
}

// A room a new shape meets, with the stretches of the shape's outline the two share.
export interface Touch {
  structure: Structure;
  room: Room;
  edges: Segment[];
}

export function touchedRooms(structures: Structure[], shape: Shape): Touch[] {
  const outline = edges(shape);
  return structures.flatMap((structure) =>
    structure.rooms.flatMap((room) => {
      const sides = edges(room.shape);
      const shared = outline.flatMap((edge) => sides.flatMap((side) => overlap(edge, side) ?? []));
      return shared.length > 0 ? [{ structure, room, edges: shared }] : [];
    }),
  );
}

export function createRoom(shape: Shape, floor: Look | null): Room {
  return { id: newId(), shape, floor, entrance: false };
}

export function createStructure(room: Room, wall: Look | null, door: Look | null, window: Look | null): Structure {
  return { id: newId(), rooms: [room], wall, door, window, doors: [], windows: [] };
}

// One structure from the room and every structure it touches. The first structure's art carries over.
export function joinRooms(structures: Structure[], ids: string[], room: Room, doors: StructureDoor[]): Structure[] {
  const joined = structures.filter((s) => ids.includes(s.id));
  const merged: Structure = {
    ...joined[0],
    doors: [...joined.flatMap((s) => s.doors), ...doors],
    windows: joined.flatMap((s) => s.windows),
  };
  return [...structures.filter((s) => !ids.includes(s.id)), withRooms(merged, [...joined.flatMap((s) => s.rooms), room])];
}

// Where a door or window goes in the wall: centered as near the point as whole squares along the wall allow, so one in
// a wall drawn on the grid lands on it. Null when the wall is too short for it.
export function openingAt(wall: Segment, point: Point, span: number, cellSize: number): Segment | null {
  const wallLength = length(wall);
  if (span > wallLength + ON_LINE) return null;
  const distance = ((point.x - wall.x1) * (wall.x2 - wall.x1) + (point.y - wall.y1) * (wall.y2 - wall.y1)) / wallLength;
  const snapped = Math.round((distance - span / 2) / cellSize) * cellSize;
  const from = Math.min(wallLength - span, Math.max(0, snapped));
  return piece(wall, from / wallLength, (from + span) / wallLength);
}

// The corners of the curve a wall is one side of, in order, out to the reach either way: the walls joined end to end
// with it that turn only a little at each corner, as the sides of a drawn ellipse do and the corners of a room do not.
function curveThrough(walls: Segment[], wall: Segment, reach: number): Point[] {
  const used = new Set([wall]);
  const turn = (a: Point, b: Point, c: Point) => {
    const heading = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);
    const angle = Math.abs(heading(b, c) - heading(a, b));
    return Math.min(angle, Math.PI * 2 - angle);
  };
  const extend = (points: Point[]) => {
    for (let run = 0; run < reach; ) {
      const [before, last] = points.slice(-2);
      const next = walls.find((w) => !used.has(w) && (samePoint(start(w), last) || samePoint(end(w), last)));
      if (!next) break;
      const far = samePoint(start(next), last) ? end(next) : start(next);
      if (turn(before, last, far) > MAX_CURVE_TURN) break;
      used.add(next);
      points.push(far);
      run += length(next);
    }
    return points;
  };
  const forward = extend([start(wall), end(wall)]);
  return extend(forward.toReversed());
}

// Curves are drawn as many short sides, each too short for a door, so one goes across several of them instead, from one
// corner of the curve to another, as near the point as fits.
function openingOnCurve(walls: Segment[], wall: Segment, point: Point, span: number): Segment | null {
  const corners = curveThrough(walls, wall, span);
  const distances = corners.map((_, i) => (i === 0 ? 0 : distance(corners[i - 1], corners[i])));
  const runs = distances.map((_, i) => distances.slice(0, i + 1).reduce((sum, d) => sum + d, 0));
  const away = (s: Segment) => distanceToSegment(point, start(s), end(s));
  const sides = corners.slice(1).map((p, i) => ({ x1: corners[i].x, y1: corners[i].y, x2: p.x, y2: p.y }));
  const nearest = sides.reduce((best, side, i) => (away(side) < away(sides[best]) ? i : best), 0);
  const aim = runs[nearest] + distances[nearest + 1] / 2;
  let best: { opening: Segment; off: number } | null = null;
  for (let i = 0; i < corners.length; i++) {
    const j = corners.findIndex((p, k) => k > i && distance(corners[i], p) >= span - ON_LINE);
    if (j === -1) break;
    const opening = { x1: corners[i].x, y1: corners[i].y, x2: corners[j].x, y2: corners[j].y };
    const bulge = Math.max(...corners.slice(i + 1, j).map((p) => distanceToSegment(p, corners[i], corners[j])));
    const off = Math.abs((runs[i] + runs[j]) / 2 - aim);
    if (bulge <= span / 4 && (!best || off < best.off)) best = { opening, off };
  }
  return best?.opening ?? null;
}

// Where a door or window goes in the wall, or across the curve the wall is part of when the wall alone is too short.
export function openingAlong(walls: Segment[], wall: Segment, point: Point, span: number, cellSize: number) {
  return openingAt(wall, point, span, cellSize) ?? openingOnCurve(walls, wall, point, span);
}

export const midpoint = (s: Segment) => ({ x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 });

export function wallAt(structures: Structure[], point: Point, reach: number) {
  for (const structure of structures.toReversed()) {
    const wall = wallSegments(structure).find((w) => distanceToSegment(point, start(w), end(w)) <= reach);
    if (wall) return { structure, wall };
  }
  return null;
}

// Where a door or window would go in the wall near the point, and the structure whose wall it is.
export function openingNear(structures: Structure[], point: Point, reach: number, span: number, cellSize: number) {
  const hit = wallAt(structures, point, reach);
  const opening = hit && openingAlong(wallSegments(hit.structure), hit.wall, point, span, cellSize);
  return hit && opening && { structure: hit.structure, opening };
}

export function openingUnder(structures: Structure[], point: Point, reach: number) {
  for (const structure of structures.toReversed()) {
    const opening = [...structure.doors, ...structure.windows].find(
      (o) => distanceToSegment(point, start(o), end(o)) <= reach,
    );
    if (opening) return { structure, opening };
  }
  return null;
}

export function roomAt(structures: Structure[], point: Point) {
  for (const structure of structures) {
    const room = structure.rooms.find((r) => shapeContains(r.shape, point));
    if (room) return { structure, room };
  }
  return null;
}

// Structure walls always block sight and light. Doors block both while closed, and windows never do, so they are left
// as gaps in the walls.
export function structureSight(map: MapDocument): { edges: Segment[]; doors: Door[]; windows: StructureWindow[] } {
  const structures = map.layers.flatMap((l) => (l.kind === "structure" && layerShown(map, l) ? l.structures : []));
  return {
    edges: structures.flatMap(wallSegments),
    doors: structures.flatMap((s) => s.doors.map((door) => ({ ...door, blocksLight: true }))),
    windows: structures.flatMap((s) => s.windows),
  };
}
