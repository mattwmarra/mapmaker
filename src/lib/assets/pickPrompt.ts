import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";

// Stands in for a painting tool while nothing it can paint with is picked: a click asks for something, where it landed.
export function createPickPrompt(onprompt: (point: Point, event: PointerEvent) => void): CanvasTool {
  let canvas: CanvasContext;
  return {
    attach(context) {
      canvas = context;
      canvas.setCursor("pointer");
    },
    detach() {
      canvas.setCursor("");
    },
    down(point, event) {
      onprompt(point, event);
    },
    move() {},
    up() {},
    leave() {},
    viewChanged() {},
  };
}

// Place mode with nothing picked still selects and moves stamps, so only a plain click that selects nothing asks for an
// asset. A drag stays the tool's own, for box selecting.
export function promptOnEmptyClick(
  tool: CanvasTool,
  selectsNothing: () => boolean,
  onprompt: (point: Point, event: PointerEvent) => void,
): CanvasTool {
  let press: { point: Point; event: PointerEvent; dragged: boolean } | null = null;
  return {
    ...tool,
    down(point, event) {
      press = event.button === 0 ? { point, event, dragged: false } : null;
      tool.down(point, event);
    },
    move(point, event) {
      if (press && Math.hypot(event.clientX - press.event.clientX, event.clientY - press.event.clientY) > 4) {
        press.dragged = true;
      }
      tool.move(point, event);
    },
    up() {
      tool.up();
      if (press && !press.dragged && selectsNothing()) onprompt(press.point, press.event);
      press = null;
    },
  };
}
