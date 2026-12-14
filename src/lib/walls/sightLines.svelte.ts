import type { Graphics } from "pixi.js";
import type { MapDocument } from "$lib/map/document";

export const WALL_COLOR = 0x6fc3ff;
export const DOOR_COLOR = 0xf2734b;

// Shared by the viewport header's toggle and the canvas.
export const sightLines = $state({ shown: true });

// Walls and doors are never part of the map image, so outside their own tool they are drawn faintly over it, one screen
// pixel wide at any zoom.
export function drawSightLines(lines: Graphics, map: MapDocument) {
  lines.clear();
  for (const wall of map.walls) {
    lines.poly(wall.points.flatMap((p) => [p.x, p.y]), false);
    lines.stroke({ color: WALL_COLOR, width: 1, alpha: 0.7, pixelLine: true });
  }
  for (const door of map.doors) {
    lines.moveTo(door.x1, door.y1).lineTo(door.x2, door.y2);
    lines.stroke({ color: DOOR_COLOR, width: 1, alpha: door.open ? 0.35 : 0.8, pixelLine: true });
  }
}
