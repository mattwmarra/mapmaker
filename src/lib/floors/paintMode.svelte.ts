import { ArtPick } from "$lib/assets/artPick.svelte";
import type { Brush } from "$lib/brush/brush";
import type { CanvasTool } from "$lib/canvas/tool";
import type { Editor } from "$lib/map/editor";
import type { MenuEntry } from "$lib/ui/menu";
import { createFloorTool, floorDrawings, type FloorSettings } from "./floorTool";

// Paints patterns onto whichever pattern layer is active, so overlays go on their own layer above the floor they cover.
export class PaintMode {
  settings = $state<FloorSettings>({ drawing: "brush", erase: false });
  readonly pattern = new ArtPick();

  createTool(editor: Editor, layerId: string, brush: Brush, snapToGrid: boolean, cellSize: number, scale: number): CanvasTool | null {
    const tool = createFloorTool(editor, layerId, brush, this.settings, this.pattern.look(cellSize, scale), snapToGrid);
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
