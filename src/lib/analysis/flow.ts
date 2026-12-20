import clipping from "polygon-clipping";
import type { Point } from "$lib/canvas/viewport";
import { layerShown, type MapDocument, type Room, type Shape } from "$lib/map/document";
import { shapeContains } from "$lib/shapes/shapes";
import { edges, midpoint } from "$lib/structures/structures";
import type { Segment } from "$lib/walls/walls";
import { distancesFrom, findChokepoints, findLoops, type Link, type Loop } from "./graph";
import { innerPoint, shapeArea } from "./space";

// Sly Flourish: a hallway bending around a 15 ft square is not a loop, so a cycle shorter than this many squares of
// walking is a fake one.
const FAKE_LOOP = 6;
// Floor left over from rooms smaller than this share of a square is rounding along their walls, not a place to be.
const MIN_FLOOR = 0.5;

// Somewhere to be: a room, or open floor outside every room, such as a cave or a yard.
export interface Space {
  id: string;
  shape: Shape;
  edges: Segment[];
  // Where its marker goes.
  center: Point;
  room: Room | null;
}

// A door or window and the spaces either side of it. A door out of every room leads nowhere, to null.
export interface Passage extends Segment {
  id: string;
  kind: "door" | "window";
  from: string;
  to: string | null;
}

export interface FlowLoop extends Loop {
  fake: boolean;
}

export interface Flow {
  spaces: Space[];
  passages: Passage[];
  loops: FlowLoop[];
  deadEnds: Set<string>;
  // Rooms and doors whose loss would split the map in two.
  chokeRooms: Set<string>;
  chokeDoors: Set<string>;
  // In squares from the nearest entrance. Spaces there is no way to have none.
  distances: Map<string, number>;
  entrances: number;
}

// The way out of the map, joining every door that leads out of all its rooms.
const OUTSIDE = "outside";

const visibleLayers = (map: MapDocument) => map.layers.filter((l) => layerShown(map, l));

function space(id: string, shape: Shape, room: Room | null, cellSize: number): Space {
  const outline = edges(shape);
  return { id, shape, edges: outline, center: innerPoint(shape, outline, cellSize / 4), room };
}

// Every room, and the floor outside them, each unbroken stretch of it one space.
export function mapSpaces(map: MapDocument): Space[] {
  const rooms = visibleLayers(map).flatMap((l) => (l.kind === "structure" ? l.structures.flatMap((s) => s.rooms) : []));
  const floors = visibleLayers(map).flatMap((l) => (l.kind === "floor" ? l.areas.map((a) => a.shape) : []));
  const open = floors.length > 0 ? clipping.difference(clipping.union(floors[0], ...floors.slice(1)), ...rooms.map((r) => r.shape)) : [];
  const minArea = map.cellSize * map.cellSize * MIN_FLOOR;
  return [
    ...rooms.map((room) => space(room.id, room.shape, room, map.cellSize)),
    ...open
      .map((polygon): Shape => [polygon])
      .filter((shape) => shapeArea(shape) >= minArea)
      .map((shape, i) => space(`floor ${i}`, shape, null, map.cellSize)),
  ];
}

// The spaces on either side of an opening, found a little way off its middle each way.
function sides(opening: Segment, spaces: Space[], cellSize: number) {
  const length = Math.hypot(opening.x2 - opening.x1, opening.y2 - opening.y1);
  const reach = cellSize / 4;
  const across = { x: (-(opening.y2 - opening.y1) / length) * reach, y: ((opening.x2 - opening.x1) / length) * reach };
  const middle = midpoint(opening);
  const at = (sign: number) =>
    spaces.find((s) => shapeContains(s.shape, { x: middle.x + across.x * sign, y: middle.y + across.y * sign }))?.id ?? null;
  return [at(1), at(-1)];
}

export function mapPassages(map: MapDocument, spaces: Space[]): Passage[] {
  const structures = visibleLayers(map).flatMap((l) => (l.kind === "structure" ? l.structures : []));
  const openings = [
    ...structures.flatMap((s) => s.doors).map((door) => ({ ...door, kind: "door" as const })),
    ...map.doors.map((door) => ({ ...door, kind: "door" as const })),
    ...structures.flatMap((s) => s.windows).map((pane) => ({ ...pane, kind: "window" as const })),
  ];
  return openings.flatMap(({ id, kind, x1, y1, x2, y2 }) => {
    const [from, to] = sides({ x1, y1, x2, y2 }, spaces, map.cellSize);
    if (from === to) return [];
    return [from ? { id, kind, x1, y1, x2, y2, from, to } : { id, kind, x1, y1, x2, y2, from: to!, to: null }];
  });
}

const walk = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// The map as a Melan diagram: spaces joined by the doors between them, and the loops, dead ends, chokepoints and
// distances from the way in that say whether it is good to explore.
export function analyzeFlow(map: MapDocument): Flow {
  const spaces = mapSpaces(map);
  const passages = mapPassages(map, spaces);
  const centers = new Map(spaces.map((s) => [s.id, s.center]));
  const doors = passages.filter((p) => p.kind === "door");
  const entrances = doors.filter((d) => d.to === null);
  const links: Link[] = doors.map((door) => {
    const at = midpoint(door);
    const length = walk(centers.get(door.from)!, at) + (door.to ? walk(at, centers.get(door.to)!) : 0);
    return { id: door.id, from: door.from, to: door.to ?? OUTSIDE, length: length / map.cellSize };
  });
  const nodes = [...spaces.map((s) => s.id), ...(entrances.length > 0 ? [OUTSIDE] : [])];
  const marked = spaces.filter((s) => s.room?.entrance).map((s) => s.id);
  const sources = [...marked, ...(entrances.length > 0 ? [OUTSIDE] : [])];
  const degree = (id: string) => links.filter((l) => l.from === id || l.to === id).length;
  const { points, bridges } = findChokepoints(nodes, links);
  const distances = distancesFrom(nodes, links, sources);
  distances.delete(OUTSIDE);
  return {
    spaces,
    passages,
    loops: findLoops(nodes, links).map((loop) => ({ ...loop, fake: loop.length < FAKE_LOOP })),
    deadEnds: new Set(spaces.filter((s) => degree(s.id) === 1).map((s) => s.id)),
    chokeRooms: new Set([...points].filter((id) => id !== OUTSIDE)),
    chokeDoors: bridges,
    distances,
    entrances: entrances.length + marked.length,
  };
}
