import clipping from "polygon-clipping";
import { newId, type FloorArea, type Look, type Shape } from "$lib/map/document";
import { shapeBounds } from "$lib/shapes/shapes";

// A quick bounds test spares areas far from the stroke a full clip, and keeps them the same object, so the canvas
// only redraws the areas a stroke touched.
function mayOverlap(a: Shape, b: Shape) {
  const p = shapeBounds(a);
  const q = shapeBounds(b);
  return p.minX < q.maxX && q.minX < p.maxX && p.minY < q.maxY && q.minY < p.maxY;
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
