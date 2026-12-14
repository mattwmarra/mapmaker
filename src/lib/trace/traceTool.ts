import { Graphics } from "pixi.js";
import type { CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import type { Editor } from "$lib/map/editor";
import { matchGrid, setTrace, type Trace } from "./trace";
import { traceStatus } from "./traceStatus.svelte";

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Dragging moves the trace image, and Shift-dragging scales it about its center.
export function createAlignTool(editor: Editor): CanvasTool {
  let drag: { from: Point; trace: Trace; scaling: boolean } | null = null;
  return {
    attach: (canvas) => canvas.setCursor("move"),
    detach: () => {},
    down: (point, event) => {
      const { trace } = editor.map;
      if (trace && trace.visible && !trace.locked) drag = { from: point, trace, scaling: event.shiftKey };
    },
    move: (point) => {
      if (!drag) return;
      const { from, trace } = drag;
      if (drag.scaling) {
        const scale = (trace.scale * distance(trace, point)) / distance(trace, from);
        editor.preview(setTrace({ ...trace, scale }));
      } else {
        editor.preview(setTrace({ ...trace, x: trace.x + point.x - from.x, y: trace.y + point.y - from.y }));
      }
    },
    up: () => {
      if (drag) editor.commitPreview();
      drag = null;
    },
    leave: () => {},
    viewChanged: () => {},
  };
}

// The two clicks mark one square of the image's own grid. Matching it is one step, so the tool switches itself off.
export function createMatchGridTool(editor: Editor): CanvasTool {
  const line = new Graphics();
  let first: Point | null = null;
  return {
    attach: (canvas) => {
      canvas.overlay.addChild(line);
      canvas.setCursor("crosshair");
    },
    detach: () => line.destroy(),
    down: (point) => {
      const { trace } = editor.map;
      if (!trace || trace.locked) return;
      if (!first) {
        first = point;
        return;
      }
      // A double-click lands both clicks on one spot, which would scale the image without limit.
      if (distance(first, point) === 0) return;
      editor.run(setTrace({ ...trace, ...matchGrid(trace, first, point, editor.map.cellSize) }));
      traceStatus.tool = null;
    },
    move: (point) => {
      if (!first) return;
      line.clear().moveTo(first.x, first.y).lineTo(point.x, point.y).stroke({ color: 0xd9a441, width: 1, pixelLine: true });
    },
    up: () => {},
    leave: () => line.clear(),
    viewChanged: () => {},
  };
}
