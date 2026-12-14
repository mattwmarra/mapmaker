import type { CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";

// Fills on a click, like a paint bucket.
export function createFillTool(onfill: (point: Point) => void): CanvasTool {
  let context: Parameters<CanvasTool["attach"]>[0];
  return {
    attach(canvas) {
      context = canvas;
      context.setCursor("cell");
    },
    detach() {
      context.setCursor("");
    },
    down(point) {
      onfill(point);
    },
    move() {},
    up() {},
    leave() {},
    viewChanged() {},
  };
}
