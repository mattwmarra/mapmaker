import clipping from "polygon-clipping";
import type { Brush } from "$lib/brush/brush";
import { createBrushTool, type BrushPainter } from "$lib/brush/brushTool";
import type { Point } from "$lib/canvas/viewport";
import { setFloorAreas } from "$lib/map/commands";
import { floorLayer, type FloorArea, type Look, type Shape } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { createShapeTool } from "$lib/shapes/shapeTool";
import { capsuleShape, type ShapeKind } from "$lib/shapes/shapes";
import { eraseFloor, paintFloor, withinMap } from "./paint";

export type FloorDrawing = "brush" | ShapeKind;

export const floorDrawings: { id: FloorDrawing; label: string; title: string }[] = [
  { id: "brush", label: "Brush", title: "Paint freehand. [ and ] shrink and grow the brush." },
  { id: "rectangle", label: "Rectangle", title: "Drag corner to corner. Shift makes a square." },
  { id: "ellipse", label: "Ellipse", title: "Drag corner to corner. Shift makes a circle." },
  {
    id: "polygon",
    label: "Polygon",
    title: "Click to add points. Double-click, Enter or clicking the first point finishes, Esc cancels.",
  },
  { id: "lasso", label: "Lasso", title: "Drag around the area to fill. Letting go closes it." },
];

// What the next stroke or shape does to the floor.
export interface FloorSettings {
  drawing: FloorDrawing;
  erase: boolean;
}

type FloorChange = (areas: FloorArea[], shape: Shape) => FloorArea[];

// A stroke is previewed whole on every dab, from the floor as it was when the stroke began, so it lands as one undo step.
function createFloorPainter(editor: Editor, layerId: string, change: FloorChange): BrushPainter {
  let before: FloorArea[] = [];
  let stroke: Shape = [];
  let lastDab: Point | null = null;
  return {
    // Each dab covers the stretch back to the last one, so dabs can sit well apart without leaving gaps.
    spacing: (radius) => radius / 2,
    begin() {
      before = floorLayer(editor.map, layerId).areas;
      stroke = [];
      lastDab = null;
    },
    dab(at, radius) {
      const reach = capsuleShape(lastDab ?? at, at, radius);
      lastDab = at;
      stroke = stroke.length > 0 ? clipping.union(stroke, reach) : reach;
      editor.preview(setFloorAreas(layerId, change(before, withinMap(stroke, editor.map))));
    },
    end() {
      editor.commitPreview();
    },
  };
}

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
  if (settings.drawing === "brush") return createBrushTool(editor, brush, createFloorPainter(editor, layerId, change));
  return createShapeTool(editor, settings.drawing, snapToGrid, (shape) => {
    const areas = change(floorLayer(editor.map, layerId).areas, withinMap(shape, editor.map));
    editor.run(setFloorAreas(layerId, areas));
  });
}
