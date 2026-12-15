import { addStamps } from "$lib/map/commands";
import type { Editor } from "$lib/map/editor";
import type { ScatterSettings } from "./scatter";
import { strokeStamps, type ScatterStroke } from "./stroke";

// The scatter stroke just laid, which can be laid again with other settings for as long as it is the last change to the
// map. Any other change ends that, since the stroke is then no longer the undo step to replace.
export class LastStroke {
  stroke = $state.raw<ScatterStroke | null>(null);
  private relaying = false;

  constructor(private editor: Editor) {
    editor.subscribe(() => {
      if (!this.relaying) this.stroke = null;
    });
  }

  // Takes the stroke back and lays the new one in its place, so the two stay one undo step.
  relay(settings: ScatterSettings, seed: number) {
    if (!this.stroke) return;
    const stroke = { ...this.stroke, settings, seed };
    this.relaying = true;
    this.editor.undo();
    this.editor.run(addStamps(stroke.layerId, strokeStamps(this.editor.map, stroke)));
    this.relaying = false;
    this.stroke = stroke;
  }
}
