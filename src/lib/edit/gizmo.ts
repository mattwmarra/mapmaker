import type { Graphics } from "pixi.js";
import type { Point } from "$lib/canvas/viewport";
import { handlePoint, type Handle } from "$lib/structures/roomHandles";
import { rectBetween, type Rect } from "./box";
import type { ItemPoint } from "./editable";

export const ACCENT = 0x2680eb;
// Screen pixels, scaled by px, the map pixels in one screen pixel, so handles stay the same size at any zoom.
const HANDLE_SIZE = 8;
const HANDLE_REACH = 10;
const ROTATE_HANDLE_GAP = 28;

// A handle on the selection's box, or the knob above it that turns it.
export type Grip = Handle | "rotate";

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const center = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
export const edges = (r: Rect) => ({ minX: r.x, minY: r.y, maxX: r.x + r.width, maxY: r.y + r.height });

export function boundsOf(points: Point[]): Rect {
  const xs = points.map((c) => c.x);
  const ys = points.map((c) => c.y);
  return rectBetween({ x: Math.min(...xs), y: Math.min(...ys) }, { x: Math.max(...xs), y: Math.max(...ys) });
}

const rotateHandle = (box: Rect, px: number) => ({ x: box.x + box.width / 2, y: box.y - ROTATE_HANDLE_GAP * px });

// With no rotate knob, the selection can only be moved and resized.
export function gripAt(box: Rect, point: Point, px: number, handles: Handle[], rotates: boolean): Grip | null {
  const reach = HANDLE_REACH * px;
  if (rotates && distance(point, rotateHandle(box, px)) <= reach) return "rotate";
  return handles.find((h) => distance(point, handlePoint(edges(box), h)) <= reach) ?? null;
}

export function drawGizmo(gizmo: Graphics, box: Rect, px: number, handles: Handle[], rotates: boolean) {
  const size = HANDLE_SIZE * px;
  const knob = rotateHandle(box, px);
  gizmo.rect(box.x, box.y, box.width, box.height);
  if (rotates) gizmo.moveTo(box.x + box.width / 2, box.y).lineTo(knob.x, knob.y);
  gizmo.stroke({ color: ACCENT, width: 1, alpha: 0.7, pixelLine: true });
  for (const handle of handles) {
    const at = handlePoint(edges(box), handle);
    gizmo.rect(at.x - size / 2, at.y - size / 2, size, size);
  }
  if (rotates) gizmo.circle(knob.x, knob.y, size / 2 + px);
  gizmo.fill(0xffffff).stroke({ color: ACCENT, width: 1, pixelLine: true });
}

export function itemPointAt(points: ItemPoint[], point: Point, px: number) {
  return points.find((p) => distance(point, p.at) <= HANDLE_REACH * px) ?? null;
}

// Round, so they read apart from the box's square handles. The points between are smaller, since they only add a point.
export function drawItemPoints(gizmo: Graphics, points: ItemPoint[], px: number) {
  for (const p of points.filter((p) => !p.between)) gizmo.circle(p.at.x, p.at.y, (HANDLE_SIZE / 2) * px);
  gizmo.fill(0xffffff).stroke({ color: ACCENT, width: 1, pixelLine: true });
  for (const p of points.filter((p) => p.between)) gizmo.circle(p.at.x, p.at.y, (HANDLE_SIZE / 4) * px);
  gizmo.fill(ACCENT).stroke({ color: 0xffffff, width: 1, pixelLine: true });
}

export function drawRubberBand(gizmo: Graphics, from: Point, to: Point) {
  const rect = rectBetween(from, to);
  gizmo
    .rect(rect.x, rect.y, rect.width, rect.height)
    .fill({ color: ACCENT, alpha: 0.12 })
    .stroke({ color: ACCENT, width: 1, pixelLine: true });
}
