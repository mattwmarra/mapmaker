import { join } from "@tauri-apps/api/path";
import { exportMap, type Audience, type ExportSettings, type RenderTile } from "$lib/export/exportMap";
import type { MapDocument, Variant } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { showVariant } from "./variants";

// Every combination of these is exported, one file each.
export interface Batch {
  variants: string[];
  audiences: Audience[];
  grids: boolean[];
  pixelsPerSquare: number[];
}

export function defaultBatch(map: MapDocument, settings: ExportSettings): Batch {
  return {
    variants: map.variants.map((v) => v.id),
    audiences: ["gm", "player"],
    grids: [settings.grid],
    pixelsPerSquare: [settings.pixelsPerSquare],
  };
}

// Windows refuses these in a file name.
const fileSafe = (name: string) => name.replace(/[<>:"/\\|?*]/g, "").trim();

// Close to the Foundry Scenery module's naming, which tells GM and player images apart by name.
export function batchFileName(map: MapDocument, variant: Variant, settings: ExportSettings, extension: string) {
  const parts = [
    fileSafe(map.name),
    fileSafe(variant.name),
    settings.audience,
    settings.grid ? "grid" : "gridless",
    `${settings.pixelsPerSquare}px`,
  ];
  return `${parts.join(" - ")}.${extension}`;
}

// One export per combination, grouped by variant so each variant is shown once.
export function batchExports(map: MapDocument, settings: ExportSettings, batch: Batch) {
  return map.variants
    .filter((v) => batch.variants.includes(v.id))
    .flatMap((variant) =>
      batch.audiences.flatMap((audience) =>
        batch.grids.flatMap((grid) =>
          batch.pixelsPerSquare.map((pixelsPerSquare) => ({
            variant,
            settings: { ...settings, audience, grid, pixelsPerSquare },
          })),
        ),
      ),
    );
}

// Each variant is shown as a preview while its files render, and the map goes back to what it showed at the end.
export async function exportBatch(
  editor: Editor,
  settings: ExportSettings,
  batch: Batch,
  folder: string,
  extension: string,
  renderTile: RenderTile,
  onprogress: (done: number, total: number) => void,
) {
  const exports = batchExports(editor.map, settings, batch);
  try {
    for (const [index, { variant, settings }] of exports.entries()) {
      if (editor.map.shownVariant !== variant.id) editor.preview(showVariant(variant.id));
      const path = await join(folder, batchFileName(editor.map, variant, settings, extension));
      await exportMap(editor.map, settings, path, renderTile, () => {});
      onprogress(index + 1, exports.length);
    }
  } finally {
    editor.cancelPreview();
  }
}
