import type { BrushPainter } from "$lib/brush/brushTool";
import { loadPick } from "$lib/assets/loadPick";
import { drawAsset, type Pick } from "$lib/assets/pick";
import { addStamps } from "$lib/map/commands";
import type { Stamp } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { createStamp, stampScale } from "$lib/stamps/stamp";
import { pointInCircle } from "./scatter";

export function createScatterPainter(editor: Editor, pick: Pick, layerId: string, placeScale: number): BrushPainter {
  const loaded = loadPick(pick);
  let stroke: Stamp[] = [];

  return {
    // One stamp per radius dragged keeps a stroke from burying the floor under assets.
    spacing: (radius) => radius,
    begin() {
      stroke = [];
    },
    // The whole stroke so far is re-previewed on each dab, so it lands as one undo step on release.
    dab(at, radius) {
      const drawn = drawAsset(pick);
      const asset = loaded.get(drawn.path);
      if (!asset) return;
      const scale = stampScale(editor.map.cellSize, drawn.pixelsPerCell) * placeScale;
      stroke.push(createStamp(asset.key, pointInCircle(at, radius), scale));
      editor.preview(addStamps(layerId, [...stroke]));
    },
    end() {
      if (stroke.length > 0) editor.commitPreview();
    },
  };
}
