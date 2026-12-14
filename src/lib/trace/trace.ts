import type { Point } from "$lib/canvas/viewport";
import type { Command } from "$lib/map/commands";
import type { MapDocument } from "$lib/map/document";

// A reference image laid under the map to build over, such as a sketch or a published module's map. It is never part
// of the map image, so it stays out of every export. The path points at the image where it lies on disk, and the map
// does not carry a copy of it.
export interface Trace {
  path: string;
  // Where its center lies, in map pixels.
  x: number;
  y: number;
  // Map pixels per image pixel.
  scale: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  // Keeps it from being dragged out of line once it is set.
  locked: boolean;
}

// Every change replaces the whole trace, so one command covers choosing, adjusting and removing it.
export function setTrace(trace: Trace | null): Command {
  let previous: Trace | null;
  return {
    apply: (map) => {
      previous = map.trace;
      map.trace = trace;
    },
    revert: (map) => {
      map.trace = previous;
    },
  };
}

// Centers the image on the map at the largest size that shows all of it, turned as it is.
export function fitToMap(map: MapDocument, image: { width: number; height: number }, rotation: number) {
  const cos = Math.abs(Math.cos(rotation));
  const sin = Math.abs(Math.sin(rotation));
  const width = image.width * cos + image.height * sin;
  const height = image.width * sin + image.height * cos;
  return { x: map.width / 2, y: map.height / 2, scale: Math.min(map.width / width, map.height / height) };
}

// The two points are one square apart on the image's own grid. The image is scaled about the first so they end up one
// map square apart, then shifted so the first lands on the nearest corner of the map's grid, which lines the two grids
// up.
export function matchGrid(trace: Trace, first: Point, second: Point, cellSize: number) {
  const factor = cellSize / Math.hypot(second.x - first.x, second.y - first.y);
  const corner = { x: Math.round(first.x / cellSize) * cellSize, y: Math.round(first.y / cellSize) * cellSize };
  return {
    x: corner.x + (trace.x - first.x) * factor,
    y: corner.y + (trace.y - first.y) * factor,
    scale: trace.scale * factor,
  };
}
