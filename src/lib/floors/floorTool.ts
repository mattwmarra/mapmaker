import type { Brush } from "$lib/brush/brush";
import { createBrushTool } from "$lib/brush/brushTool";
import { createShapePainter } from "$lib/brush/shapePainter";
import { setFloorAreas } from "$lib/map/commands";
import { floorLayer, type FloorArea, type Look, type Shape } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { createShapeTool } from "$lib/shapes/shapeTool";
import { withinMap, type ShapeKind } from "$lib/shapes/shapes";
import { createFillTool } from "./fillTool";
import { eraseFloor, fillRegion, paintFloor } from "./paint";

export type FloorDrawing = "brush" | ShapeKind | "fill";

export const floorDrawings: { id: FloorDrawing; label: string; title: string }[] = [
  { id: "brush", label: "Brush", title: "Paint freehand. [ and ] or an Alt+right-drag resize the brush." },
  {
    id: "rectangle",
    label: "Rectangle",
    title: "Drag corner to corner. Shift makes a square. Typing 30, Tab, 20 while dragging makes it 30 × 20 ft.",
  },
  {
    id: "ellipse",
    label: "Ellipse",
    title: "Drag corner to corner. Shift makes a circle. Typing 30, Tab, 20 while dragging makes it 30 × 20 ft.",
  },
  {
    id: "polygon",
    label: "Polygon",
    title: "Click to add points. Double-click, Enter or clicking the first point finishes, Esc cancels.",
  },
  { id: "lasso", label: "Lasso", title: "Drag around the area to fill. Letting go closes it." },
  { id: "fill", label: "Fill", title: "Click to fill the patch of floor, or the bare ground, under the cursor." },
];

// What the next stroke or shape does to the floor.
export interface FloorSettings {
  drawing: FloorDrawing;
  erase: boolean;
}

type FloorChange = (areas: FloorArea[], shape: Shape) => FloorArea[];

// Erasing works with no pattern picked; painting needs one.
export function createFloorTool(
  editor: Editor,
  layerId: string,
  brush: Brush,
  settings: FloorSettings,
  pattern: Look | null,
  snapToGrid: boolean,
) {
  if (!pattern && !settings.erase) return null;
  const change: FloorChange = (areas, shape) =>
    pattern && !settings.erase ? paintFloor(areas, shape, pattern) : eraseFloor(areas, shape);
  if (settings.drawing === "brush") {
    const painter = createShapePainter(editor, () => {
      const before = floorLayer(editor.map, layerId).areas;
      return (stroke) => setFloorAreas(layerId, change(before, withinMap(stroke, editor.map)));
    });
    return createBrushTool(editor, brush, painter, settings.erase);
  }
  if (settings.drawing === "fill") {
    return createFillTool((point) => {
      const areas = floorLayer(editor.map, layerId).areas;
      editor.run(setFloorAreas(layerId, change(areas, fillRegion(areas, editor.map, point))));
    });
  }
  return createShapeTool(editor, settings.drawing, snapToGrid, (shape) => {
    const areas = change(floorLayer(editor.map, layerId).areas, withinMap(shape, editor.map));
    editor.run(setFloorAreas(layerId, areas));
  });
}
