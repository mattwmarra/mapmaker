import { newId, type LayerMask, type MapDocument, type MaskStroke, type Shape } from "$lib/map/document";
import { traceShape } from "$lib/paint/softMask";

// Drawn coarser than the map, like a paint mark's mask, since soft edges have little detail to lose, and capped to stay
// within what a texture can hold.
const MASK_PIXELS_PER_CELL = 64;
const MAX_MASK_SIZE = 4096;

export function createMask(shows: boolean): LayerMask {
  return { on: true, shows, strokes: [] };
}

export function maskStroke(shape: Shape, hides: boolean, softness: number, opacity: number): MaskStroke {
  return { id: newId(), shape, hides, softness, opacity };
}

// Photoshop's Invert: what showed is hidden and what was hidden shows, stroke for stroke.
export function invertedMask(mask: LayerMask): LayerMask {
  return { ...mask, shows: !mask.shows, strokes: mask.strokes.map((s) => ({ ...s, hides: !s.hides })) };
}

// White where the layer shows, over the map's area, at no more than the size given along its longer side. Outside the
// map the layer is hidden, which also cuts a paint or water layer at the map's edge.
export function drawMask(mask: LayerMask, map: MapDocument, longestSide = MAX_MASK_SIZE) {
  const resolution = Math.min(MASK_PIXELS_PER_CELL / map.cellSize, longestSide / Math.max(map.width, map.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(map.width * resolution));
  canvas.height = Math.max(1, Math.ceil(map.height * resolution));
  const context = canvas.getContext("2d")!;
  context.setTransform(resolution, 0, 0, resolution, 0, 0);
  context.fillStyle = "#ffffff";
  if (mask.shows) context.fillRect(0, 0, map.width, map.height);
  for (const stroke of mask.strokes) {
    // A blur's radius is in canvas pixels, which the transform leaves unscaled.
    context.filter = stroke.softness > 0 ? `blur(${(stroke.softness * resolution) / 2}px)` : "none";
    context.globalCompositeOperation = stroke.hides ? "destination-out" : "source-over";
    context.globalAlpha = stroke.opacity;
    traceShape(context, stroke.shape);
    context.fill("evenodd");
  }
  return canvas;
}
