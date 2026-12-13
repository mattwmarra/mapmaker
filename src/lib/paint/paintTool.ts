import type { Brush } from "$lib/brush/brush";
import { createBrushTool } from "$lib/brush/brushTool";
import { createShapePainter } from "$lib/brush/shapePainter";
import type { CanvasTool } from "$lib/canvas/tool";
import type { FloorSettings } from "$lib/floors/floorTool";
import { setPaintMarks } from "$lib/map/commands";
import { newId, paintLayer, type Look, type PaintMark, type Shape } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { createShapeTool } from "$lib/shapes/shapeTool";
import { withinMap } from "$lib/shapes/shapes";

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
      // A stroke that starts off the map covers nothing until it reaches it.
      return (stroke) => setPaintMarks(layerId, stroke.length > 0 ? [...before, mark(id, stroke)] : before);
    });
    return createBrushTool(editor, brush, painter);
  }
  return createShapeTool(editor, settings.drawing, snapToGrid, (shape) => {
    const covered = withinMap(shape, editor.map);
    if (covered.length > 0) editor.run(setPaintMarks(layerId, [...marks(), mark(newId(), covered)]));
  });
}
