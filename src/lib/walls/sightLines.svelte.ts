import type { Graphics } from "pixi.js";
import type { Door, MapDocument } from "$lib/map/document";
import { dashes } from "./walls";

export const WALL_COLOR = 0x6fc3ff;
export const DOOR_COLOR = 0xf2734b;

// Shared by the viewport header's toggle and the canvas.
export const sightLines = $state({ shown: true });

// A secret door is dashed, so it reads as a door only the GM knows about.
export function traceDoor(lines: Graphics, door: Door, cellSize: number) {
  for (const s of door.secret ? dashes(door, cellSize / 8) : [door]) lines.moveTo(s.x1, s.y1).lineTo(s.x2, s.y2);
}

// Walls and doors are never part of the map image, so outside their own tool they are drawn faintly over it, one screen
// pixel wide at any zoom.
export function drawSightLines(lines: Graphics, map: MapDocument) {
  lines.clear();
  for (const wall of map.walls) {
    lines.poly(wall.points.flatMap((p) => [p.x, p.y]), false);
    lines.stroke({ color: WALL_COLOR, width: 1, alpha: 0.7, pixelLine: true });
  }
  for (const door of map.doors) {
    traceDoor(lines, door, map.cellSize);
    lines.stroke({ color: DOOR_COLOR, width: 1, alpha: door.open ? 0.35 : 0.8, pixelLine: true });
  }
}
