import { Graphics } from "pixi.js";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import type { Editor } from "$lib/map/editor";
import type { MenuEntry } from "$lib/ui/menu";
import type { Brush } from "./brush";
import { dabsToward } from "./stroke";

const ERASER_COLOR = 0xff6b6b;
// Screen pixels from the center to each end of the eraser's cross.
const CROSS_SIZE = 5;
// Softness in squares, as the bars offer it.
const MAX_SOFTNESS = 8;
const SOFTNESS_STEP = 0.25;

// What a brush does to the map. A stroke is begin, a dab at the press and at each spacing along the drag, then end,
// so a painter can gather the whole stroke into one undo step.
export interface BrushPainter {
  // Map pixels between dabs for a brush of this radius.
  spacing(radius: number): number;
  begin(): void;
  dab(at: Point, radius: number): void;
  end(): void;
}

export function createBrushTool(
  editor: Editor,
  brush: Brush,
  painter: BrushPainter,
  erasing: boolean,
  menu?: () => MenuEntry[],
  // Settings whose softness, in squares, an Alt+right-drag up and down changes.
  soft?: { softness: number },
): CanvasTool {
  const ring = new Graphics();
  let context: CanvasContext;
  let pointer: Point | null = null;
  let lastDab: Point | null = null;
  let unsubscribe = () => {};
  let dragStart: { squares: number; softness: number } | null = null;

  const radius = () => brush.squares * editor.map.cellSize;

  // Dark and light rings side by side, so the outline shows on both bright floors and dark walls. An eraser's light ring
  // is red with a cross at its center, so a stroke never starts in the wrong one.
  function drawRing() {
    ring.clear();
    if (!pointer) return;
    const px = 1 / context.zoom();
    ring
      .circle(pointer.x, pointer.y, radius())
      .stroke({ color: 0x000000, width: 1, alpha: 0.6, pixelLine: true })
      .circle(pointer.x, pointer.y, radius() - px)
      .stroke({ color: erasing ? ERASER_COLOR : 0xffffff, width: 1, alpha: 0.8, pixelLine: true });
    // Paint fades out past the brush's edge, so while sizing a soft brush a faint ring shows how far.
    if (dragStart && soft && soft.softness > 0) {
      ring
        .circle(pointer.x, pointer.y, radius() + soft.softness * editor.map.cellSize)
        .stroke({ color: 0xffffff, width: 1, alpha: 0.35, pixelLine: true });
    }
    if (erasing) {
      const arm = CROSS_SIZE * px;
      ring
        .moveTo(pointer.x - arm, pointer.y - arm)
        .lineTo(pointer.x + arm, pointer.y + arm)
        .moveTo(pointer.x + arm, pointer.y - arm)
        .lineTo(pointer.x - arm, pointer.y + arm)
        .stroke({ color: ERASER_COLOR, width: 2 * px });
    }
  }

  return {
    attach(canvas) {
      context = canvas;
      context.overlay.addChild(ring);
      context.setCursor("crosshair");
      unsubscribe = brush.subscribe(drawRing);
    },
    detach() {
      // Switching tools mid-stroke should keep what was painted rather than drop it.
      this.up();
      unsubscribe();
      context.setCursor("");
      ring.destroy();
    },
    down(point) {
      painter.begin();
      painter.dab(point, radius());
      lastDab = point;
    },
    move(point) {
      pointer = point;
      drawRing();
      if (!lastDab) return;
      for (const dab of dabsToward(lastDab, point, painter.spacing(radius()))) {
        painter.dab(dab, radius());
        lastDab = dab;
      }
    },
    up() {
      if (!lastDab) return;
      lastDab = null;
      painter.end();
    },
    leave() {
      pointer = null;
      drawRing();
    },
    viewChanged: drawRing,
    menu,
    // Across sizes the brush with its edge following the pointer, and up softens it, as in Photoshop.
    brushDrag: {
      begin() {
        dragStart = { squares: brush.squares, softness: soft?.softness ?? 0 };
        drawRing();
      },
      drag(dx, dy) {
        const start = dragStart!;
        const squares = (pixels: number) => pixels / context.zoom() / editor.map.cellSize;
        if (soft) {
          const softness = Math.round((start.softness - squares(dy)) / SOFTNESS_STEP) * SOFTNESS_STEP;
          soft.softness = Math.min(MAX_SOFTNESS, Math.max(0, softness));
        }
        brush.setSize(start.squares + squares(dx));
      },
      end() {
        dragStart = null;
        drawRing();
      },
    },
  };
}
