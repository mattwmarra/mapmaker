import { ArtPick } from "$lib/assets/artPick.svelte";
import type { Brush } from "$lib/brush/brush";
import type { CanvasTool } from "$lib/canvas/tool";
import { createFloorTool, floorDrawings, type FloorSettings } from "$lib/floors/floorTool";
import type { Editor } from "$lib/map/editor";
import { createPathTool, type PathSettings } from "$lib/paths/pathTool";
import type { MenuEntry } from "$lib/ui/menu";
import { createWaterTool, waterPresets, type WaterSettings } from "$lib/water/waterTool";
import { createPaintTool, type PaintSettings } from "./paintTool";

// Paints patterns onto the active layer: crisp fills on a floor layer, soft blending marks on a paint layer, art laid
// along a curve on a path layer, and water on a water layer. Overlays go on a layer of their own above the floor they
// cover.
export class PaintMode {
  settings = $state<PaintSettings>({ drawing: "brush", erase: false, softness: 0.5, opacity: 1 });
  pathSettings = $state<PathSettings>({ width: 1, smooth: true, fadeEnds: true, blocksLight: false });
  waterSettings = $state<WaterSettings>({ drawing: "brush", erase: false, ...waterPresets[0].style });
  readonly pattern = new ArtPick();
  // Path art runs along a path rather than tiling, so it is picked apart from the pattern.
  readonly pathArt = new ArtPick();

  createTool(
    editor: Editor,
    layerId: string,
    kind: "floor" | "paint" | "paths" | "water",
    brush: Brush,
    snapToGrid: boolean,
    cellSize: number,
    scale: number,
  ): CanvasTool | null {
    if (kind === "paths") {
      const look = this.pathArt.look(cellSize, scale);
      return look && createPathTool(editor, layerId, this.pathSettings, look.asset, snapToGrid);
    }
    if (kind === "water") {
      const tool = createWaterTool(editor, layerId, brush, this.waterSettings, snapToGrid);
      return { ...tool, menu: () => this.menu(this.waterSettings) };
    }
    const look = this.pattern.look(cellSize, scale);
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
