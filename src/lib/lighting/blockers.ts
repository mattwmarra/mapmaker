import type { Point } from "$lib/canvas/viewport";
import type { Rect } from "$lib/edit/box";
import type { Door, MapDocument } from "$lib/map/document";
import { structureSight } from "$lib/structures/structures";
import { wallEdges, type Segment } from "$lib/walls/walls";

// A structure's doors are bare openings until it has door art.
const doorways = (map: MapDocument) =>
  new Set(
    map.layers.flatMap((l) => (l.kind === "structure" ? l.structures.flatMap((s) => (s.door ? [] : s.doors.map((d) => d.id))) : [])),
  );

// Bare openings stand open whatever their setting.
export function structureDoors(map: MapDocument): Door[] {
  const openings = doorways(map);
  return structureSight(map).doors.map((door) => ({ ...door, open: door.open || openings.has(door.id) }));
}

// The structure doors that have door art, so a tabletop can open and close them.
export function structureDoorsWithArt(map: MapDocument): Door[] {
  const openings = doorways(map);
  return structureSight(map).doors.filter((door) => !openings.has(door.id));
}

// The edges that stop local light: walls that block light, less the openings doors sit in, the walls of structures,
// and the doors that block light while closed.
export function lightBlockers(map: MapDocument): Segment[] {
  const structures = structureSight(map);
  const walls = wallEdges(map.walls.filter((w) => w.blocksLight), map.doors);
  const doors = [...map.doors, ...structureDoors(map)]
    .filter((d) => d.blocksLight && !d.open)
    .map(({ x1, y1, x2, y2 }) => ({ x1, y1, x2, y2 }));
  return [...walls, ...structures.edges, ...doors];
}

// The edges that stop sight in a virtual tabletop: every wall, whether or not it blocks light, less the openings doors
// sit in, the walls of structures, and closed doors.
export function sightBlockers(map: MapDocument): Segment[] {
  const doors = [...map.doors, ...structureDoors(map)]
    .filter((d) => !d.open)
    .map(({ x1, y1, x2, y2 }) => ({ x1, y1, x2, y2 }));
  return [...wallEdges(map.walls, map.doors), ...structureSight(map).edges, ...doors];
}

// The edges of a solid stamp's outline on its far side from the light. The near edges are left out, so the stamp itself
// stays lit and only what lies behind it falls into shadow. A light inside the outline is not blocked by it at all.
export function shadowEdges(outline: Point[], source: Point): Segment[] {
  const turn = outline.reduce((sum, p, i) => {
    const q = outline[(i + 1) % outline.length];
    return sum + p.x * q.y - q.x * p.y;
  }, 0);
  const edges = outline.map((a, i) => ({ a, b: outline[(i + 1) % outline.length] }));
  // The light is on the inner side of a far edge, the same side as the rest of the outline.
  const far = edges.filter(({ a, b }) => Math.sign(turn) * ((b.x - a.x) * (source.y - a.y) - (b.y - a.y) * (source.x - a.x)) > 0);
  if (far.length === edges.length) return [];
  return far.map(({ a, b }) => ({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
}

// A light only needs the edges that can cast a shadow inside the area it lights.
export function blockersWithin(segments: Segment[], area: Rect) {
  return segments.filter(
    (s) =>
      Math.max(s.x1, s.x2) >= area.x &&
      Math.min(s.x1, s.x2) <= area.x + area.width &&
      Math.max(s.y1, s.y2) >= area.y &&
      Math.min(s.y1, s.y2) <= area.y + area.height,
  );
}
