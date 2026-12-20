import clipping from "polygon-clipping";
import { distanceToSegment } from "$lib/canvas/geometry";
import type { Point } from "$lib/canvas/viewport";
import { lightBlockers, structureDoors } from "$lib/lighting/blockers";
import { lightCovers } from "$lib/lighting/light";
import { layerShown, type Light, type MapDocument, type Shape } from "$lib/map/document";
import { shapeBounds, shapeCenter, shapeContains } from "$lib/shapes/shapes";
import { midpoint, structureSight } from "$lib/structures/structures";
import type { Segment } from "$lib/walls/walls";
import { mapSpaces, type Space } from "./flow";
import { clearance, crosses, insidePoints, shapeArea } from "./space";

export type CheckKind = "leak" | "narrow" | "sourceless" | "empty" | "partial";

// Something to look at before exporting, and where on the map it is.
export interface Finding {
  kind: CheckKind;
  text: string;
  at: Point;
}

// How far, in map pixels, a door may sit off a room's edge and still be one of its doors.
const ON_EDGE = 1;
// A square covered less than this is clearly free to stand in, and more than the next clearly blocked.
const PARTLY = [0.2, 0.8];

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const ends = (s: Segment): [Point, Point] => [
  { x: s.x1, y: s.y1 },
  { x: s.x2, y: s.y2 },
];
const onEdge = (point: Point, space: Space) => space.edges.some((e) => distanceToSegment(point, ...ends(e)) <= ON_EDGE);

// Lights that a torch, a brazier or a lantern would give off. Line and gradient lights stand for daylight and glows.
const localLights = (map: MapDocument) =>
  map.layers
    .flatMap((l) => (l.kind === "lighting" && layerShown(map, l) ? l.lights : []))
    .filter((l) => !l.global && !l.shadow && (l.shape === "circle" || l.shape === "cone"));

// Points just outside a room, a few to a square along each of its walls.
function justOutside(space: Space, cellSize: number): { inWall: Point; outside: Point }[] {
  return space.edges.flatMap((edge) => {
    const length = Math.hypot(edge.x2 - edge.x1, edge.y2 - edge.y1);
    const count = Math.max(1, Math.ceil(length / (cellSize / 4)));
    const off = { x: (-(edge.y2 - edge.y1) / length) * 2, y: ((edge.x2 - edge.x1) / length) * 2 };
    return Array.from({ length: count }, (_, i) => (i + 0.5) / count).flatMap((t) => {
      const inWall = { x: edge.x1 + (edge.x2 - edge.x1) * t, y: edge.y1 + (edge.y2 - edge.y1) * t };
      const sides = [1, -1].map((sign) => ({ x: inWall.x + off.x * sign, y: inWall.y + off.y * sign }));
      const outside = sides.filter((p) => !shapeContains(space.shape, p));
      return outside.length === 1 ? [{ inWall, outside: outside[0] }] : [];
    });
  });
}

// A closed room should keep its light in, so light reaching past its walls shows through a window or a gap.
function lightLeaks(map: MapDocument, rooms: Space[]): Finding[] {
  const open = new Set([...map.doors, ...structureDoors(map)].filter((d) => d.open).map((d) => d.id));
  const doors = [...map.doors, ...structureSight(map).doors];
  const windows = structureSight(map).windows;
  const blockers = lightBlockers(map);
  const leak = (light: Light, room: Space): Finding[] => {
    const source = { x: light.x1, y: light.y1 };
    const gap = justOutside(room, map.cellSize).find(
      ({ outside }) =>
        lightCovers(light, outside, 0) && !blockers.some((b) => crosses({ x1: source.x, y1: source.y, x2: outside.x, y2: outside.y }, b)),
    );
    if (!gap) return [];
    const throughWindow = windows.some((w) => distanceToSegment(gap.inWall, ...ends(w)) <= ON_EDGE);
    const text = `Light leaks out of a closed room through ${throughWindow ? "a window" : "a gap in its walls"}`;
    return [{ kind: "leak", text, at: gap.inWall }];
  };
  return localLights(map).flatMap((light) => {
    const room = rooms.find((r) => shapeContains(r.shape, { x: light.x1, y: light.y1 }));
    const closed = room && !doors.some((d) => open.has(d.id) && onEdge(midpoint(d), room));
    return room && closed ? leak(light, room) : [];
  });
}

// Where a space pinches too narrow for a medium token, or the middle of a space too narrow throughout. Null when one
// can go everywhere in it.
function pinch(space: Space, cellSize: number): Point | null {
  const step = cellSize / 4;
  // Allows for a passage a square wide that runs off the grid, whose middle falls between the points.
  const need = cellSize / 2 - step / 2;
  const points = insidePoints(space.shape, step);
  const free = new Map(
    points.filter(({ point }) => clearance(point, space.edges) >= need).map((p) => [`${p.column} ${p.row}`, p]),
  );
  if (free.size === 0) return points.length > 0 ? space.center : null;
  const around = ({ column, row }: (typeof points)[number]) =>
    [`${column + 1} ${row}`, `${column - 1} ${row}`, `${column} ${row + 1}`, `${column} ${row - 1}`];
  const parts: (typeof points)[] = [];
  const left = new Set(free.keys());
  for (const start of free.keys()) {
    if (!left.delete(start)) continue;
    const part = [free.get(start)!];
    for (let i = 0; i < part.length; i++) {
      for (const key of around(part[i])) if (left.delete(key)) part.push(free.get(key)!);
    }
    parts.push(part);
  }
  if (parts.length < 2) return null;
  // The pinch lies between the two biggest parts, where their rims come closest.
  const rim = (part: typeof points) => part.filter((p) => around(p).some((key) => !free.has(key)));
  const [a, b] = parts.toSorted((p, q) => q.length - p.length).map(rim);
  let nearest = { distance: Infinity, at: space.center };
  for (const p of a) {
    for (const q of b) {
      const distance = Math.hypot(p.point.x - q.point.x, p.point.y - q.point.y);
      if (distance < nearest.distance) nearest = { distance, at: { x: (p.point.x + q.point.x) / 2, y: (p.point.y + q.point.y) / 2 } };
    }
  }
  return nearest.at;
}

function narrowPassages(map: MapDocument, spaces: Space[]): Finding[] {
  const structures = map.layers.flatMap((l) => (l.kind === "structure" && layerShown(map, l) ? l.structures : []));
  const doors = [...map.doors, ...structures.flatMap((s) => s.doors)].filter(
    (d) => Math.hypot(d.x2 - d.x1, d.y2 - d.y1) < map.cellSize - ON_EDGE,
  );
  return [
    ...doors.map((d): Finding => ({ kind: "narrow", text: "Door is narrower than a square", at: midpoint(d) })),
    ...spaces.flatMap((space): Finding[] => {
      const at = pinch(space, map.cellSize);
      const text = `${space.room ? "Room" : "Open floor"} narrows to less than a square`;
      return at ? [{ kind: "narrow", text, at }] : [];
    }),
  ];
}

function sourcelessLights(map: MapDocument): Finding[] {
  const stamps = map.layers.flatMap((l) => (l.kind === "stamps" && layerShown(map, l) ? l.stamps : []));
  const reach = map.cellSize / 2;
  return localLights(map)
    .filter((light) => !stamps.some((s) => Math.hypot(s.x - light.x1, s.y - light.y1) <= reach))
    .map((light) => ({ kind: "sourceless", text: "Light has no stamp at its source", at: { x: light.x1, y: light.y1 } }));
}

function overlaps(a: Shape, b: Shape) {
  const p = shapeBounds(a);
  const q = shapeBounds(b);
  const apart = p.maxX < q.minX || q.maxX < p.minX || p.maxY < q.minY || q.maxY < p.minY;
  return !apart && clipping.intersection(a, b).length > 0;
}

// A room with no stamps, labels, paint or water in it is just a floor.
function emptyRooms(map: MapDocument, spaces: Space[]): Finding[] {
  const points = map.layers.flatMap((l): Point[] => (l.kind === "stamps" ? l.stamps : l.kind === "labels" ? l.labels : []));
  const shapes = map.layers.flatMap((l) =>
    l.kind === "paint" ? l.marks.filter((m) => m.pattern).map((m) => m.shape) : l.kind === "water" ? l.bodies.map((b) => b.shape) : [],
  );
  return spaces
    .filter((s) => s.room && !points.some((p) => shapeContains(s.shape, p)) && !shapes.some((shape) => overlaps(shape, s.shape)))
    .map((s) => ({ kind: "empty", text: "Room has nothing in it", at: s.center }));
}

// Squares a light-blocking stamp covers only part of, which leave a player asking whether a token can stand there. The
// outlines are the stamps' as placed on the map.
function partlyBlocked(outlines: Point[][], cellSize: number): Finding[] {
  const solids = outlines.filter((o) => o.length >= 3).map((o): Shape => [[[...o, o[0]].map((p) => [p.x, p.y])]]);
  if (solids.length === 0) return [];
  const square = cellSize * cellSize;
  return clipping.union(solids[0], ...solids.slice(1)).flatMap((polygon): Finding[] => {
    const { minX, minY, maxX, maxY } = shapeBounds([polygon]);
    let count = 0;
    for (let y = Math.floor(minY / cellSize) * cellSize; y < maxY; y += cellSize) {
      for (let x = Math.floor(minX / cellSize) * cellSize; x < maxX; x += cellSize) {
        const cell: Shape = [[[[x, y], [x + cellSize, y], [x + cellSize, y + cellSize], [x, y + cellSize], [x, y]]]];
        const covered = shapeArea(clipping.intersection([polygon], cell)) / square;
        if (covered > PARTLY[0] && covered < PARTLY[1]) count++;
      }
    }
    const text = `Light-blocking stamp covers part of ${plural(count, "square")}`;
    return count > 0 ? [{ kind: "partial", text, at: shapeCenter([polygon]) }] : [];
  });
}

export function checkMap(map: MapDocument, outlines: Point[][]): Finding[] {
  const spaces = mapSpaces(map);
  const rooms = spaces.filter((s) => s.room);
  return [
    ...lightLeaks(map, rooms),
    ...narrowPassages(map, spaces),
    ...sourcelessLights(map),
    ...emptyRooms(map, rooms),
    ...partlyBlocked(outlines, map.cellSize),
  ];
}
