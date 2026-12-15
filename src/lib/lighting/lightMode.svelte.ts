import type { CanvasTool } from "$lib/canvas/tool";
import { Selection } from "$lib/edit/selection";
import type { Light } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { defaultLightSettings, type LightSettings } from "./light";
import { editLight } from "./lightEditable";
import { createLightTool } from "./lightTool";

// Draws and shapes lights on a lighting layer. Its selection is the one Edit mode works on there too, so a light picked
// in either stays picked in the other.
export class LightMode {
  settings = $state(defaultLightSettings());
  readonly selection = new Selection();

  createTool(editor: Editor, layerId: string): CanvasTool {
    return createLightTool(editor, layerId, this.selection, this.settings);
  }

  // With a light selected the bar edits it; otherwise it sets up the next light drawn.
  change(editor: Editor, layerId: string | null, selected: Light | null, changes: Partial<LightSettings>, done: boolean) {
    if (selected && layerId) editLight(editor, layerId, selected, changes, done);
    else this.settings = { ...this.settings, ...changes };
  }
}
