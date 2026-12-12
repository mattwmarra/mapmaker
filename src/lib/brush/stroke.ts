import type { Point } from "$lib/canvas/viewport";

// Dabs land every `spacing` map pixels along the path from the last dab, so a fast drag leaves no gaps
// and a slow one does not pile dabs on top of each other.
export function dabsToward(lastDab: Point, pointer: Point, spacing: number): Point[] {
  const dx = pointer.x - lastDab.x;
  const dy = pointer.y - lastDab.y;
  const length = Math.hypot(dx, dy);
  const count = Math.floor(length / spacing);
  return Array.from({ length: count }, (_, i) => {
    const t = ((i + 1) * spacing) / length;
    return { x: lastDab.x + dx * t, y: lastDab.y + dy * t };
  });
}
