import { distanceToSegment } from "$lib/canvas/geometry";
import type { Point } from "$lib/canvas/viewport";
import type { Rect } from "$lib/edit/box";
import { newId, type Light } from "$lib/map/document";
import type { Segment } from "$lib/walls/walls";
import type { LightSettings } from "./light";

// An edge light runs along a line drawn freehand, such as the top of a cliff, and casts away from it in one direction
// as far as its width, like a shadow falling from the cliff onto the ground below.

export const edgeLine = (light: Light): Point[] => light.points.map((p) => ({ x: light.x1 + p.x, y: light.y1 + p.y }));

export function edgeSegments(light: Light): Segment[] {
  const line = edgeLine(light);
  return line.slice(1).map((p, i) => ({ x1: line[i].x, y1: line[i].y, x2: p.x, y2: p.y }));
}

// Toward its end point, as far as its width.
export function edgeSweep(light: Light): Point {
  const length = Math.hypot(light.x2 - light.x1, light.y2 - light.y1) || 1;
  return { x: ((light.x2 - light.x1) / length) * light.width, y: ((light.y2 - light.y1) / length) * light.width };
}

// The knob that sets the way and the length, out from the middle of the line.
export function edgeHandle(light: Light): Point {
  const line = edgeLine(light);
  const middle = line[Math.floor(line.length / 2)];
  const sweep = edgeSweep(light);
  return { x: middle.x + sweep.x, y: middle.y + sweep.y };
}

// The way and the length that put the knob at the point.
export function edgeAimedAt(light: Light, point: Point): Pick<Light, "x2" | "y2" | "width"> {
  const line = edgeLine(light);
  const middle = line[Math.floor(line.length / 2)];
  const width = Math.hypot(point.x - middle.x, point.y - middle.y);
  if (width === 0) return { x2: light.x2, y2: light.y2, width: light.width };
  return { x2: light.x1 + (point.x - middle.x) / width, y2: light.y1 + (point.y - middle.y) / width, width };
}

const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;

// How far along the sweep a point lies, from 0 at the line to 1 at the far end, taking the nearest stretch of line
// behind it. Null where the edge does not reach. The light shader works the same out per pixel.
export function sweptShare(light: Light, point: Point): number | null {
  const sweep = edgeSweep(light);
  let nearest: number | null = null;
  for (const s of edgeSegments(light)) {
    const along = { x: s.x2 - s.x1, y: s.y2 - s.y1 };
    const denominator = cross(sweep, along);
    if (Math.abs(denominator) < 1e-9) continue;
    const offset = { x: point.x - s.x1, y: point.y - s.y1 };
    const share = cross(offset, along) / denominator;
    const u = cross(sweep, offset) / denominator;
    if (share >= 0 && share <= 1 && u >= 0 && u <= 1 && (nearest === null || share < nearest)) nearest = share;
  }
  return nearest;
}

export function edgeDistance(light: Light, point: Point) {
  return Math.min(...edgeSegments(light).map((s) => distanceToSegment(point, { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 })));
}

export function edgeBounds(light: Light): Rect {
  const sweep = edgeSweep(light);
  const line = edgeLine(light);
  const all = [...line, ...line.map((p) => ({ x: p.x + sweep.x, y: p.y + sweep.y }))];
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

// From a drag along the line. It casts to the right of the way it was drawn, which is down the screen for a line drawn
// left to right, and can be turned with its knob after.
export function edgeLight(settings: LightSettings, drawn: Point[]): Light {
  const start = drawn[0];
  const last = drawn[drawn.length - 1];
  const chord = Math.hypot(last.x - start.x, last.y - start.y) || 1;
  return {
    id: newId(),
    ...settings,
    x1: start.x,
    y1: start.y,
    x2: start.x - (last.y - start.y) / chord,
    y2: start.y + (last.x - start.x) / chord,
    points: drawn.map((p) => ({ x: p.x - start.x, y: p.y - start.y })),
    stamp: null,
  };
}

// A light switched to an edge has no drawn line, so it runs one straight between its two points.
export function edgeBetweenEnds(light: Light): Pick<Light, "x2" | "y2" | "points"> {
  const { x2, y2, points } = edgeLight(light, [
    { x: light.x1, y: light.y1 },
    { x: light.x2, y: light.y2 },
  ]);
  return { x2, y2, points };
}
