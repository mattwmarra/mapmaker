import type { PaintMark, Shape } from "$lib/map/document";
import { shapeBounds } from "$lib/shapes/shapes";

// Masks are drawn coarser than the map, since a fading edge has little detail to lose, and big ones coarser still so
// they stay within what a texture can hold.
const MASK_PIXELS_PER_CELL = 64;
const MAX_MASK_SIZE = 4096;

// The area a mark can show in: its shape grown by its fading edge.
export function markBounds(mark: PaintMark) {
  const { minX, minY, maxX, maxY } = shapeBounds(mark.shape);
  const pad = mark.softness;
  return { x: minX - pad, y: minY - pad, width: maxX - minX + 2 * pad, height: maxY - minY + 2 * pad };
}

export function marksOverlap(a: PaintMark, b: PaintMark) {
  const p = markBounds(a);
  const q = markBounds(b);
  return p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height;
}

export function traceShape(context: CanvasRenderingContext2D, shape: Shape) {
  context.beginPath();
  for (const ring of shape.flat()) {
    ring.forEach(([x, y], i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
    context.closePath();
  }
}

// White where the mark shows, fading out over its softness, with the erasers painted after it cut back out. The canvas
// covers markBounds, at whatever resolution fits.
export function drawSoftMask(mark: PaintMark, erasers: PaintMark[], cellSize: number) {
  const area = markBounds(mark);
  const resolution = Math.min(MASK_PIXELS_PER_CELL / cellSize, MAX_MASK_SIZE / area.width, MAX_MASK_SIZE / area.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(area.width * resolution));
  canvas.height = Math.max(1, Math.ceil(area.height * resolution));
  const context = canvas.getContext("2d")!;
  context.setTransform(resolution, 0, 0, resolution, -area.x * resolution, -area.y * resolution);
  const fill = (m: PaintMark) => {
    // A blur's radius is in canvas pixels, which the transform leaves unscaled.
    context.filter = m.softness > 0 ? `blur(${(m.softness * resolution) / 2}px)` : "none";
    traceShape(context, m.shape);
    context.fill("evenodd");
  };
  context.fillStyle = "#ffffff";
  fill(mark);
  context.globalCompositeOperation = "destination-out";
  for (const eraser of erasers) {
    context.globalAlpha = eraser.opacity;
    fill(eraser);
  }
  return { canvas, area };
}
