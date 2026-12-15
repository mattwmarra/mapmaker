import type { Brush } from "$lib/brush/brush";
import { createBrushTool } from "$lib/brush/brushTool";
import { createShapePainter } from "$lib/brush/shapePainter";
import type { CanvasTool } from "$lib/canvas/tool";
import { createFillTool } from "$lib/floors/fillTool";
import { fillRegion } from "$lib/floors/paint";
import type { FloorSettings } from "$lib/floors/floorTool";
import { setWaterBodies } from "$lib/map/commands";
import { waterLayer, type Look, type Shape, type WaterBody } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { createShapeTool } from "$lib/shapes/shapeTool";
import type { Terrain } from "$lib/traits/traits";
import { eraseWater, paintWater } from "./water";

// What the next stroke or shape does to the water, and how new water looks.
export interface WaterSettings extends FloorSettings {
  deep: string;
  shallow: string;
  // In squares.
  shore: number;
  foam: boolean;
  ripples: boolean;
  terrain: Terrain | null;
  // Whether new water takes Paint mode's picked texture in place of its colors.
  textured: boolean;
}

// Wading is difficult, and lava burns. A preset leaves the choice of a texture alone, so a textured lake keeps its art
// when it turns to swamp.
export const waterPresets: { name: string; style: Omit<WaterSettings, keyof FloorSettings | "textured"> }[] = [
  { name: "Pond", style: { deep: "#1d4a52", shallow: "#5b9a8b", shore: 1, foam: true, ripples: true, terrain: "difficult" } },
  { name: "Sea", style: { deep: "#0d3557", shallow: "#3b93a8", shore: 2, foam: true, ripples: true, terrain: "difficult" } },
  {
    name: "Swamp",
    style: { deep: "#2c3419", shallow: "#66733a", shore: 0.75, foam: false, ripples: false, terrain: "difficult" },
  },
  // Dark crust at the edge, glowing hotter toward the middle.
  { name: "Lava", style: { deep: "#ff8a1f", shallow: "#4a1406", shore: 1, foam: false, ripples: true, terrain: "hazard" } },
];

// Water past the map's edge is kept, unlike floor, since the layer is cut at the frame and a body dragged off the map
// should come back whole.
export function createWaterTool(
  editor: Editor,
  layerId: string,
  brush: Brush,
  settings: WaterSettings,
  pattern: Look | null,
  snapToGrid: boolean,
): CanvasTool {
  const change = (water: WaterBody[], shape: Shape) => {
    if (settings.erase) return eraseWater(water, shape);
    const { deep, shallow, foam, ripples, terrain } = settings;
    const shore = settings.shore * editor.map.cellSize;
    return paintWater(water, shape, { deep, shallow, shore, foam, ripples, terrain, pattern });
  };
  const bodies = () => waterLayer(editor.map, layerId).bodies;
  if (settings.drawing === "brush") {
    const painter = createShapePainter(editor, () => {
      const before = bodies();
      return (stroke) => setWaterBodies(layerId, change(before, stroke));
    });
    return createBrushTool(editor, brush, painter, settings.erase);
  }
  // A click in a body restyles or erases that body, and a click on dry ground floods it, joining the water around it.
  if (settings.drawing === "fill") {
    return createFillTool((point) => {
      const water = bodies();
      editor.run(setWaterBodies(layerId, change(water, fillRegion(water, editor.map, point))));
    });
  }
  return createShapeTool(editor, settings.drawing, snapToGrid, (shape) => editor.run(setWaterBodies(layerId, change(bodies(), shape))));
}
