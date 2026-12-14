import clipping from "polygon-clipping";
import type { Point } from "$lib/canvas/viewport";
import { newId, type FloorArea, type Look, type MapDocument, type Shape } from "$lib/map/document";
import { mapShape, shapeBounds, shapeContains } from "$lib/shapes/shapes";

// A quick bounds test spares areas far from the stroke a full clip, and keeps them the same object, so the canvas
// only redraws the areas a stroke touched.
function mayOverlap(a: Shape, b: Shape) {
  const p = shapeBounds(a);
  const q = shapeBounds(b);
  return p.minX < q.maxX && q.minX < p.maxX && p.minY < q.maxY && q.minY < p.maxY;
}

// What a paint bucket at the point covers: the stretch of floor under it, or else the bare ground around it, up to the
// floor's edges. Empty off the map.
export function fillRegion(areas: { shape: Shape }[], map: MapDocument, point: Point): Shape {
  const under = areas.find((a) => shapeContains(a.shape, point));
  const ground = under ? under.shape : clipping.difference(mapShape(map), ...areas.map((a) => a.shape));
  const piece = ground.find((polygon) => shapeContains([polygon], point));
  return piece ? [piece] : [];
}

export function eraseFloor(areas: FloorArea[], shape: Shape): FloorArea[] {
  return areas.flatMap((area) => {
    if (!mayOverlap(area.shape, shape)) return [area];
    const left = clipping.difference(area.shape, shape);
    return left.length > 0 ? [{ ...area, shape: left }] : [];
  });
}

// The painted shape replaces whatever floor was under it, and joins the area already filled with the same pattern,
// so the tiling stays continuous across strokes.
export function paintFloor(areas: FloorArea[], shape: Shape, pattern: Look): FloorArea[] {
  // Paint that fell entirely off the map.
  if (shape.length === 0) return areas;
  const kept = eraseFloor(areas, shape);
  const same = kept.find((a) => a.pattern === pattern.asset && a.scale === pattern.scale);
  if (!same) return [...kept, { id: newId(), pattern: pattern.asset, scale: pattern.scale, shape }];
  return kept.map((a) => (a === same ? { ...a, shape: clipping.union(a.shape, shape) } : a));
}
