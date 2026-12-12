import type { Point } from "$lib/canvas/viewport";

// The square root spreads points evenly over the circle instead of bunching them at its center.
export function pointInCircle(center: Point, radius: number, random = Math.random): Point {
  const distance = radius * Math.sqrt(random());
  const angle = random() * Math.PI * 2;
  return { x: center.x + distance * Math.cos(angle), y: center.y + distance * Math.sin(angle) };
}
