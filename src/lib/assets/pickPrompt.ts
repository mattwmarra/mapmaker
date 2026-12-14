import type { CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";

// Stands in for a painting tool while nothing it can paint with is picked: a click asks for something, where it landed.
export function createPickPrompt(onprompt: (point: Point, event: PointerEvent) => void): CanvasTool {
  return {
    attach() {},
    detach() {},
    down(point, event) {
      onprompt(point, event);
    },
    move() {},
    up() {},
    leave() {},
    viewChanged() {},
  };
}
