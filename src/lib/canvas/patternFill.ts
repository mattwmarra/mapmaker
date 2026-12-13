import { FillPattern, Matrix, type Graphics, type Texture } from "pixi.js";
import type { Shape } from "$lib/map/document";

// The tiling is anchored to the map rather than the shape, so it runs on unbroken from one shape to the next.
export function fillShape(graphics: Graphics, shape: Shape, texture: Texture, scale: number) {
  const fill = new FillPattern(texture, "repeat");
  fill.setTransform(new Matrix().scale(scale, scale));
  for (const [outline, ...holes] of shape) {
    graphics.poly(outline.flat()).fill(fill);
    for (const hole of holes) graphics.poly(hole.flat()).cut();
  }
}
