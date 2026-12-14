import type { Point } from "$lib/canvas/viewport";
import type { DropShadow } from "$lib/map/document";

// How far the shadow sits from what casts it, in map pixels. The map's y axis points down, so clockwise angles fall
// down the screen.
export function shadowOffset({ angle, distance }: DropShadow): Point {
  const radians = (angle * Math.PI) / 180;
  return { x: Math.cos(radians) * distance, y: Math.sin(radians) * distance };
}
