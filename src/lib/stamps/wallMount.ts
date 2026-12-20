import { distanceToSegment } from "$lib/canvas/geometry";
import type { Point } from "$lib/canvas/viewport";
import type { StampChanges } from "$lib/edit/transform";
import { snapTurned, type Size } from "$lib/grid/snap";
import type { MapDocument, Stamp } from "$lib/map/document";
import { structureSight } from "$lib/structures/structures";
import { wallEdges, type Segment } from "$lib/walls/walls";

// Where a wall-mounted stamp sits: its center, its turn, and the wall it hangs on.
export interface Mount {
  x: number;
  y: number;
  rotation: number;
  wall: Segment;
}

// Structure walls and drawn walls, with doorways and windows cut out, since nothing hangs across an opening.
export function mountingWalls(map: MapDocument): Segment[] {
  return [...structureSight(map).edges, ...wallEdges(map.walls, map.doors)];
}

// Wall art is drawn with the wall along its top edge, so the stamp turns until its top edge lies on the wall and its
// bottom faces the side the point is on, which is the room's side when placing from inside it. It slides along the wall
// to the point, kept within the wall's ends when it fits so it never hangs past a corner or over a doorway.
export function mountOn(wall: Segment, point: Point, size: Size): Mount {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const length = Math.hypot(dx, dy);
  const along = { x: dx / length, y: dy / length };
  const offset = { x: point.x - wall.x1, y: point.y - wall.y1 };
  const side = offset.y * along.x - offset.x * along.y < 0 ? -1 : 1;
  const out = { x: -along.y * side, y: along.x * side };
  const half = size.width / 2;
  const reached = offset.x * along.x + offset.y * along.y;
  const slid = length < size.width ? length / 2 : Math.min(length - half, Math.max(half, reached));
  const turn = Math.atan2(out.y, out.x) - Math.PI / 2;
  return {
    x: wall.x1 + along.x * slid + out.x * (size.height / 2),
    y: wall.y1 + along.y * slid + out.y * (size.height / 2),
    rotation: Math.atan2(Math.sin(turn), Math.cos(turn)),
    wall,
  };
}

// The stamp mounted on the nearest wall within reach of the point, if any.
export function mountNear(point: Point, walls: Segment[], size: Size, reach: number): Mount | null {
  let nearest: Segment | null = null;
  let distance = reach;
  for (const wall of walls) {
    const d = distanceToSegment(point, { x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 });
    if (d > distance) continue;
    nearest = wall;
    distance = d;
  }
  return nearest && mountOn(nearest, point, size);
}

// Slides the stamp along its wall to line up with the point, such as one snapped to the grid, staying on its side.
export function slideTo(mount: Mount, point: Point, size: Size): Mount {
  const out = { x: -Math.sin(mount.rotation), y: Math.cos(mount.rotation) };
  const across = (point.x - mount.x) * out.x + (point.y - mount.y) * out.y;
  return mountOn(mount.wall, { x: point.x - out.x * across, y: point.y - out.y * across }, size);
}

// Hangs each stamp on the wall nearest it however far off, as placing it would, so a stamp made wall-mounted after it
// was placed goes up on its wall. Snapping slides it along the wall in whole squares. Sizes are the stamps' own.
export function mountedOnNearest(map: MapDocument, stamps: Stamp[], sizes: Size[], snap: boolean): StampChanges {
  const walls = mountingWalls(map);
  return new Map(
    stamps.flatMap((stamp, i) => {
      const mount = mountNear(stamp, walls, sizes[i], Infinity);
      if (!mount) return [];
      const at = snap ? slideTo(mount, snapTurned(mount, sizes[i], mount.rotation, map.cellSize), sizes[i]) : mount;
      return [[stamp.id, { x: at.x, y: at.y, rotation: at.rotation }]];
    }),
  );
}
