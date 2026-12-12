import clipping from "polygon-clipping";
import { newId, type FloorArea, type MapDocument, type Shape } from "$lib/map/document";

export interface Pattern {
  key: string;
  scale: number;
}

function bounds(shape: Shape) {
  const points = shape.flatMap((polygon) => polygon[0]);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

// A quick bounds test spares areas far from the stroke a full clip, and keeps them the same object, so the canvas
// only redraws the areas a stroke touched.
function mayOverlap(a: Shape, b: Shape) {
  const p = bounds(a);
  const q = bounds(b);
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
export function paintFloor(areas: FloorArea[], shape: Shape, pattern: Pattern): FloorArea[] {
  // Paint that fell entirely off the map.
  if (shape.length === 0) return areas;
  const kept = eraseFloor(areas, shape);
  const same = kept.find((a) => a.pattern === pattern.key && a.scale === pattern.scale);
  if (!same) return [...kept, { id: newId(), pattern: pattern.key, scale: pattern.scale, shape }];
  return kept.map((a) => (a === same ? { ...a, shape: clipping.union(a.shape, shape) } : a));
}

// Floor past the map's edge would never show in an export.
export function withinMap(shape: Shape, map: MapDocument): Shape {
  const { width: w, height: h } = map;
  return clipping.intersection(shape, [
    [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
      [0, 0],
    ],
  ]);
}
