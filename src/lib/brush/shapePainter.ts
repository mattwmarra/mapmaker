import clipping from "polygon-clipping";
import type { Point } from "$lib/canvas/viewport";
import type { Command } from "$lib/map/commands";
import type { Shape } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { capsuleShape } from "$lib/shapes/shapes";
import type { BrushPainter } from "./brushTool";

// Paints the ground a stroke covers as one shape. start runs as the stroke begins and returns what the stroke so far
// does to the map, which is previewed whole on every dab, so the stroke lands as one undo step.
export function createShapePainter(editor: Editor, start: () => (stroke: Shape) => Command): BrushPainter {
  let change: (stroke: Shape) => Command;
  let stroke: Shape = [];
  let lastDab: Point | null = null;
  return {
    // Each dab covers the stretch back to the last one, so dabs can sit well apart without leaving gaps.
    spacing: (radius) => radius / 2,
    begin() {
      change = start();
      stroke = [];
      lastDab = null;
    },
    dab(at, radius) {
      const reach = capsuleShape(lastDab ?? at, at, radius);
      try {
        stroke = stroke.length > 0 ? clipping.union(stroke, reach) : reach;
      } catch {
        // polygon-clipping gives up on some near-degenerate unions. The dab is skipped, and since lastDab stays put the
        // next one covers its stretch.
        return;
      }
      lastDab = at;
      editor.preview(change(stroke));
    },
    end() {
      editor.commitPreview();
    },
  };
}
