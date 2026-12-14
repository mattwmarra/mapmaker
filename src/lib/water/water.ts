import clipping from "polygon-clipping";
import { newId, type Shape, type WaterBody, type WaterLook } from "$lib/map/document";
import { shapeBounds } from "$lib/shapes/shapes";

// Inclusive, unlike a floor's overlap test, since water drawn against a body's edge joins it too.
function near(a: Shape, b: Shape) {
  const p = shapeBounds(a);
  const q = shapeBounds(b);
  return p.minX <= q.maxX && q.minX <= p.maxX && p.minY <= q.maxY && q.minY <= p.maxY;
}

const touches = (a: Shape, b: Shape) => near(a, b) && clipping.union(a, b).length < a.length + b.length;

// Each unbroken stretch is a body of its own, so a pond cut in two can be picked up one half at a time. The first keeps
// the id, which spares the canvas a new view.
function bodies(shape: Shape, look: WaterLook, id: string): WaterBody[] {
  return shape.map((polygon, i) => ({ ...look, id: i === 0 ? id : newId(), shape: [polygon] }));
}

// The water joins every body it touches into one, which takes the look it was drawn with, so a dab of a new color
// restyles a whole pond.
export function paintWater(water: WaterBody[], shape: Shape, look: WaterLook): WaterBody[] {
  if (shape.length === 0) return water;
  const joined = water.filter((body) => touches(body.shape, shape));
  const rest = water.filter((body) => !joined.includes(body));
  const merged = clipping.union(shape, ...joined.map((body) => body.shape));
  return [...rest, ...bodies(merged, look, joined[0]?.id ?? newId())];
}

export function eraseWater(water: WaterBody[], shape: Shape): WaterBody[] {
  return water.flatMap((body) => {
    return near(body.shape, shape) ? bodies(clipping.difference(body.shape, shape), body, body.id) : [body];
  });
}
