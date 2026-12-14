import { ArtPick } from "$lib/assets/artPick.svelte";
import type { Brush } from "$lib/brush/brush";
import type { CanvasTool } from "$lib/canvas/tool";
import { createFloorTool, floorDrawings } from "$lib/floors/floorTool";
import type { Editor } from "$lib/map/editor";
import { createPathTool, type PathSettings } from "$lib/paths/pathTool";
import type { MenuEntry } from "$lib/ui/menu";
import { createPaintTool, type PaintSettings } from "./paintTool";

// Paints patterns onto the active layer: crisp fills on a floor layer, soft blending marks on a paint layer, and art
// laid along a curve on a path layer. Overlays go on a layer of their own above the floor they cover.
export class PaintMode {
  settings = $state<PaintSettings>({ drawing: "brush", erase: false, softness: 0.5, opacity: 1 });
  pathSettings = $state<PathSettings>({ width: 1, smooth: true, fadeEnds: true });
  readonly pattern = new ArtPick();
  // Path art runs along a path rather than tiling, so it is picked apart from the pattern.
  readonly pathArt = new ArtPick();

  createTool(
    editor: Editor,
    layerId: string,
    kind: "floor" | "paint" | "paths",
    brush: Brush,
    snapToGrid: boolean,
    cellSize: number,
    scale: number,
  ): CanvasTool | null {
    if (kind === "paths") {
      const look = this.pathArt.look(cellSize, scale);
      return look && createPathTool(editor, layerId, this.pathSettings, look.asset, snapToGrid);
    }
    const look = this.pattern.look(cellSize, scale);
    const tool =
      kind === "paint"
        ? createPaintTool(editor, layerId, brush, this.settings, look, snapToGrid)
        : createFloorTool(editor, layerId, brush, this.settings, look, snapToGrid);
    return tool && { ...tool, menu: () => this.menu() };
  }

  private menu(): MenuEntry[] {
    const drawings = floorDrawings.map(({ id, label }) => ({
      label,
      checked: this.settings.drawing === id,
      action: () => (this.settings.drawing = id),
    }));
    const erase = { label: "Erase", checked: this.settings.erase, action: () => (this.settings.erase = !this.settings.erase) };
    return [...drawings, "separator", erase];
  }
}
