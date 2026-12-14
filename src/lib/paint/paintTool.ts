import type { Brush } from "$lib/brush/brush";
import { createBrushTool } from "$lib/brush/brushTool";
import { createShapePainter } from "$lib/brush/shapePainter";
import type { CanvasTool } from "$lib/canvas/tool";
import type { FloorSettings } from "$lib/floors/floorTool";
import { setPaintMarks } from "$lib/map/commands";
import { newId, paintLayer, type Look, type PaintMark, type Shape } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { createShapeTool } from "$lib/shapes/shapeTool";

export interface PaintSettings extends FloorSettings {
  // In squares.
  softness: number;
  opacity: number;
}

// Each stroke or shape lands as a mark of its own over the ones before, so paint builds up and blends where it overlaps.
export function createPaintTool(
  editor: Editor,
  layerId: string,
  brush: Brush,
  settings: PaintSettings,
  pattern: Look | null,
  snapToGrid: boolean,
): CanvasTool | null {
  if (!pattern && !settings.erase) return null;
  const marks = () => paintLayer(editor.map, layerId).marks;
  const mark = (id: string, shape: Shape): PaintMark => ({
    id,
    pattern: settings.erase ? null : pattern,
    shape,
    softness: settings.softness * editor.map.cellSize,
    opacity: settings.opacity,
  });
  if (settings.drawing === "brush") {
    const painter = createShapePainter(editor, () => {
      const before = marks();
      const id = newId();
      return (stroke) => setPaintMarks(layerId, [...before, mark(id, stroke)]);
    });
    return createBrushTool(editor, brush, painter);
  }
  return createShapeTool(editor, settings.drawing, snapToGrid, (shape) =>
    editor.run(setPaintMarks(layerId, [...marks(), mark(newId(), shape)])),
  );
}
