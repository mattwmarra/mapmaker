import type { Graphics } from "pixi.js";
import type { Point } from "$lib/canvas/viewport";
import { rectBetween, type Rect } from "./box";

export const ACCENT = 0xd9a441;
// Screen pixels, scaled by px, the map pixels in one screen pixel, so handles stay the same size at any zoom.
const HANDLE_SIZE = 8;
const HANDLE_REACH = 10;
const ROTATE_HANDLE_GAP = 28;

export type Handle = "scale" | "rotate";

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const center = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

export function boundsOf(points: Point[]): Rect {
  const xs = points.map((c) => c.x);
  const ys = points.map((c) => c.y);
  return rectBetween({ x: Math.min(...xs), y: Math.min(...ys) }, { x: Math.max(...xs), y: Math.max(...ys) });
}

function boxCorners(r: Rect): Point[] {
  return [
    { x: r.x, y: r.y },
    { x: r.x + r.width, y: r.y },
    { x: r.x + r.width, y: r.y + r.height },
    { x: r.x, y: r.y + r.height },
  ];
}

const rotateHandle = (box: Rect, px: number) => ({ x: box.x + box.width / 2, y: box.y - ROTATE_HANDLE_GAP * px });

export function handleAt(box: Rect, point: Point, px: number): Handle | null {
  const reach = HANDLE_REACH * px;
  if (distance(point, rotateHandle(box, px)) <= reach) return "rotate";
  if (boxCorners(box).some((corner) => distance(point, corner) <= reach)) return "scale";
  return null;
}

export function drawGizmo(gizmo: Graphics, box: Rect, px: number) {
  const size = HANDLE_SIZE * px;
  const knob = rotateHandle(box, px);
  gizmo
    .rect(box.x, box.y, box.width, box.height)
    .moveTo(box.x + box.width / 2, box.y)
    .lineTo(knob.x, knob.y)
    .stroke({ color: ACCENT, width: 1, alpha: 0.7, pixelLine: true });
  for (const corner of boxCorners(box)) {
    gizmo.rect(corner.x - size / 2, corner.y - size / 2, size, size);
  }
  gizmo.circle(knob.x, knob.y, size / 2 + px).fill(0xffffff).stroke({ color: ACCENT, width: 1, pixelLine: true });
}

export function drawRubberBand(gizmo: Graphics, from: Point, to: Point) {
  const rect = rectBetween(from, to);
  gizmo
    .rect(rect.x, rect.y, rect.width, rect.height)
    .fill({ color: ACCENT, alpha: 0.12 })
    .stroke({ color: ACCENT, width: 1, pixelLine: true });
}
