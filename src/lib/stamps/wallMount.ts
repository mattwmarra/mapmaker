import { Assets, type Texture } from "pixi.js";
import { assetUrl } from "$lib/assets/library";
import { distanceToSegment } from "$lib/canvas/geometry";
import type { Point } from "$lib/canvas/viewport";
import type { StampChanges } from "$lib/edit/transform";
import { snapTurned, type Size } from "$lib/grid/snap";
import { layerShown, type MapDocument, type Stamp } from "$lib/map/document";
import { wallSegments, wallThickness } from "$lib/structures/structures";
import { traitsOf } from "$lib/traits/traits";
import { wallEdges, type Segment } from "$lib/walls/walls";

// A wall as it is drawn, so a stamp can sit against its face. Drawn sight walls are bare lines.
export interface MountWall extends Segment {
  thickness: number;
}

// Where a wall-mounted stamp sits: its center, its turn, and the wall it hangs on.
export interface Mount {
  x: number;
  y: number;
  rotation: number;
  wall: MountWall;
}

// Art on the canvas has already loaded, so its size is known without waiting. Art still loading has none yet.
export function loadedTexture(asset: string) {
  const url = assetUrl(asset);
  return Assets.cache.has(url) ? Assets.get<Texture>(url) : null;
}

// Structure walls and drawn walls, with doorways and windows cut out, since nothing hangs across an opening.
export function mountingWalls(map: MapDocument): MountWall[] {
  const structures = map.layers.flatMap((l) => (l.kind === "structure" && layerShown(map, l) ? l.structures : []));
  const structureWalls = structures.flatMap((structure) => {
    const art = structure.wall && loadedTexture(structure.wall.asset);
    const thickness = wallThickness(structure.wall, art, map.cellSize);
    return wallSegments(structure).map((wall) => ({ ...wall, thickness }));
  });
  return [...structureWalls, ...wallEdges(map.walls, map.doors).map((wall) => ({ ...wall, thickness: 0 }))];
}

// Wall-mounted art is drawn with the wall along its right edge, so the stamp turns until that edge lies flat against the
// wall's face, reaching into the side the point is on, which is the room's side when placing from inside it. It slides
// along the wall to the point, kept within the wall's ends when it fits so it never hangs past a corner or over a
// doorway.
export function mountOn(wall: MountWall, point: Point, size: Size): Mount {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const length = Math.hypot(dx, dy);
  const along = { x: dx / length, y: dy / length };
  const offset = { x: point.x - wall.x1, y: point.y - wall.y1 };
  const side = offset.y * along.x - offset.x * along.y < 0 ? -1 : 1;
  const out = { x: -along.y * side, y: along.x * side };
  const half = size.height / 2;
  const reached = offset.x * along.x + offset.y * along.y;
  const slid = length < size.height ? length / 2 : Math.min(length - half, Math.max(half, reached));
  const across = wall.thickness / 2 + size.width / 2;
  const turn = Math.atan2(out.y, out.x) - Math.PI;
  return {
    x: wall.x1 + along.x * slid + out.x * across,
    y: wall.y1 + along.y * slid + out.y * across,
    rotation: Math.atan2(Math.sin(turn), Math.cos(turn)),
    wall,
  };
}

// The stamp mounted on the nearest wall within reach of the point, if any.
export function mountNear(point: Point, walls: MountWall[], size: Size, reach: number): Mount | null {
  let nearest: MountWall | null = null;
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
  const out = { x: -Math.cos(mount.rotation), y: -Math.sin(mount.rotation) };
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

// A wall-mounted stamp dragged within a square of a wall hangs on it, turning to face away from it as it goes, so it
// slides along walls and round corners. Away from every wall it moves as dragged.
export function hangMoved(
  map: MapDocument,
  walls: MountWall[],
  stamps: Stamp[],
  changes: StampChanges,
  sizeOf: (stamp: Stamp) => Size | null,
): StampChanges {
  return new Map(
    stamps.map((stamp) => {
      const change = changes.get(stamp.id) ?? {};
      const size = traitsOf(map, stamp.asset).wallMounted ? sizeOf(stamp) : null;
      const to = { x: change.x ?? stamp.x, y: change.y ?? stamp.y };
      const mount = size && mountNear(to, walls, size, map.cellSize);
      return [stamp.id, mount ? { ...change, x: mount.x, y: mount.y, rotation: mount.rotation } : change];
    }),
  );
}
