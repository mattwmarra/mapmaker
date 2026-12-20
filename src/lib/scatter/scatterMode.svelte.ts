import type { Pick } from "$lib/assets/pick";
import type { Brush } from "$lib/brush/brush";
import { createBrushTool } from "$lib/brush/brushTool";
import type { CanvasTool } from "$lib/canvas/tool";
import type { Editor } from "$lib/map/editor";
import { LastStroke } from "./lastStroke.svelte";
import { defaultScatter } from "./scatter";
import { createScatterPainter } from "./scatterPainter";

// Sprays the picked assets across a stamp layer with a brush, and keeps the last stroke so it can be reshuffled.
export class ScatterMode {
  settings = $state(defaultScatter());
  previewOpen = $state(true);
  readonly lastStroke: LastStroke;

  constructor(editor: Editor) {
    this.lastStroke = new LastStroke(editor);
  }

  // Null with nothing picked to scatter, unless erasing, which clears everything under the brush whatever is picked.
  createTool(editor: Editor, layerId: string, pick: Pick | null, brush: Brush, scale: number, onstop: () => void): CanvasTool | null {
    if (!pick && !this.settings.erase) return null;
    const painter = createScatterPainter(editor, pick, layerId, scale, this.settings, this.lastStroke);
    return createBrushTool(editor, brush, painter, this.settings.erase, () => [
      { label: "Erase", checked: this.settings.erase, action: () => (this.settings.erase = !this.settings.erase) },
      { label: "Stop Scattering", shortcutId: "selection.escape", disabled: !pick, action: onstop },
    ]);
  }
}
