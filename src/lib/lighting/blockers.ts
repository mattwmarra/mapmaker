import type { Rect } from "$lib/edit/box";
import type { MapDocument } from "$lib/map/document";
import { structureSight } from "$lib/structures/structures";
import { wallEdges, type Segment } from "$lib/walls/walls";

// The edges that stop local light: walls that block light, less the openings doors sit in, the walls of structures,
// and the doors that block light while closed.
export function lightBlockers(map: MapDocument): Segment[] {
  const structures = structureSight(map);
  const walls = wallEdges(map.walls.filter((w) => w.blocksLight), map.doors);
  const doors = [...map.doors, ...structures.doors]
    .filter((d) => d.blocksLight && !d.open)
    .map(({ x1, y1, x2, y2 }) => ({ x1, y1, x2, y2 }));
  return [...walls, ...structures.edges, ...doors];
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
