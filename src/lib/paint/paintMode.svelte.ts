import { ArtPick } from "$lib/assets/artPick.svelte";
import type { Brush } from "$lib/brush/brush";
import type { CanvasTool } from "$lib/canvas/tool";
import { createFloorTool, floorDrawings } from "$lib/floors/floorTool";
import type { Editor } from "$lib/map/editor";
import type { MenuEntry } from "$lib/ui/menu";
import { createPaintTool, type PaintSettings } from "./paintTool";

// Paints patterns onto the active layer: crisp fills on a floor layer, soft blending marks on a paint layer. Overlays go
// on a layer of their own above the floor they cover.
export class PaintMode {
  settings = $state<PaintSettings>({ drawing: "brush", erase: false, softness: 0.5, opacity: 1 });
  readonly pattern = new ArtPick();

  createTool(
    editor: Editor,
    layerId: string,
    kind: "floor" | "paint",
    brush: Brush,
    snapToGrid: boolean,
    cellSize: number,
    scale: number,
  ): CanvasTool | null {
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
