import { importedPixelsPerCell } from "$lib/assets/loadPick";
import { importAsset } from "$lib/assets/library";
import { drawAsset, type Pick } from "$lib/assets/pick";
import { selectedStamps } from "$lib/edit/selection";
import { updateItems } from "$lib/map/commands";
import { stampLayer, type Stamp } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { onStampLayers } from "$lib/stamps/stampLayers";
import { message } from "$lib/ui/dialogs";

export interface Art {
  key: string;
  pixelsPerCell: number;
}

// Placing sizes art by its pixels per square, so a 1x1 asset fills a square whatever it was drawn at. Swapping keeps
// that: a stamp keeps its scale relative to its own art's natural size, and the new art lands at the same relative
// size of its own. Art whose pixels per square is not known is taken as drawn at the new art's.
export function swappedArt(stamps: Stamp[], draw: () => Art, pixelsPerCell: ReadonlyMap<string, number>) {
  return new Map(
    stamps.map((s): [string, Partial<Stamp>] => {
      const art = draw();
      const was = pixelsPerCell.get(s.asset) ?? art.pixelsPerCell;
      return [s.id, { asset: art.key, scale: (s.scale * was) / art.pixelsPerCell }];
    }),
  );
}

// Each stamp draws its own art from the pick, so swapping to a group mixes it, as placing from one does. One undo step.
export async function swapArt(editor: Editor, ids: string[], pick: Pick) {
  try {
    const keys = new Map(await Promise.all(pick.assets.map(async (a) => [a.path, await importAsset(a.path)] as const)));
    const draw = () => {
      const drawn = drawAsset(pick);
      return { key: keys.get(drawn.path)!, pixelsPerCell: drawn.pixelsPerCell };
    };
    const changes = swappedArt(selectedStamps(editor.map, new Set(ids)), draw, importedPixelsPerCell);
    editor.run(onStampLayers((layerId) => updateItems((map) => stampLayer(map, layerId).stamps, changes)));
    for (const a of pick.assets) importedPixelsPerCell.set(keys.get(a.path)!, a.pixelsPerCell);
  } catch (error) {
    message(String(error), { title: "Could not swap art", kind: "error" });
  }
}
