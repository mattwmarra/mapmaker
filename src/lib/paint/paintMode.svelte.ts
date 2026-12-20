import { ArtPick } from "$lib/assets/artPick.svelte";
import type { Brush } from "$lib/brush/brush";
import type { CanvasTool } from "$lib/canvas/tool";
import { createFloorTool, floorDrawings, type FloorSettings } from "$lib/floors/floorTool";
import type { Editor } from "$lib/map/editor";
import type { MenuEntry } from "$lib/ui/menu";
import { createWaterTool, waterPresets, type WaterSettings } from "$lib/water/waterTool";
import { createPaintTool, type PaintSettings } from "./paintTool";

// Paints patterns onto the active layer: crisp fills on a floor layer, soft blending marks on a paint layer, and water
// on a water layer. Overlays go on a layer of their own above the floor they
// cover.
export class PaintMode {
  settings = $state<PaintSettings>({ drawing: "brush", erase: false, softness: 0.5, opacity: 1 });
  waterSettings = $state<WaterSettings>({ drawing: "brush", erase: false, textured: false, ...waterPresets[0].style });
  readonly pattern = new ArtPick();

  createTool(
    editor: Editor,
    layerId: string,
    kind: "floor" | "paint" | "water",
    brush: Brush,
    snapToGrid: boolean,
    cellSize: number,
    scale: number,
  ): CanvasTool | null {
    const look = this.pattern.look(cellSize, scale);
    if (kind === "water") {
      const { textured, erase } = this.waterSettings;
      // Textured water waits for a texture, as a texture layer does, unless it is only erasing.
      if (textured && !look && !erase) return null;
      const tool = createWaterTool(editor, layerId, brush, this.waterSettings, textured ? look : null, snapToGrid);
      return { ...tool, menu: () => this.menu(this.waterSettings) };
    }
    const tool =
      kind === "paint"
        ? createPaintTool(editor, layerId, brush, this.settings, look, snapToGrid)
        : createFloorTool(editor, layerId, brush, this.settings, look, snapToGrid);
    return tool && { ...tool, menu: () => this.menu(this.settings) };
  }

  private menu(settings: FloorSettings): MenuEntry[] {
    const drawings = floorDrawings.map(({ id, label }) => ({
      label,
      checked: settings.drawing === id,
      action: () => (settings.drawing = id),
    }));
    const erase = { label: "Erase", checked: settings.erase, action: () => (settings.erase = !settings.erase) };
    return [...drawings, "separator", erase];
  }
}
