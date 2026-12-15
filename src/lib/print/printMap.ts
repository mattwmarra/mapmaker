import { invoke } from "@tauri-apps/api/core";
import { exportSize, imageTiles, sendTile, type ExportSettings, type RenderTile } from "$lib/export/exportMap";
import type { MapDocument } from "$lib/map/document";

export type Paper = "letter" | "a4";

// Sharp enough that tile art holds its detail on paper, and a map of a few dozen squares a side stays an image Rust
// can hold whole, about the size of a tabletop export.
export const PRINT_DPI = 150;

// Renders like an image export at one inch per square, and Rust cuts it into sheets. The grid is left out of the image
// so a sheet with nothing else on it can be skipped; Rust draws it back as crisp lines over the sheets it prints.
// Baked lighting would cover the paper the ink saver keeps white, so the ink saver leaves it out too.
export async function printMap(
  map: MapDocument,
  settings: ExportSettings,
  path: string,
  renderTile: RenderTile,
  onprogress: (done: number, total: number) => void,
) {
  const { scale, width, height } = exportSize(map, PRINT_DPI);
  const tiles = imageTiles(width, height);
  const lit = settings.bakeLighting && !settings.inkSaver;
  await invoke("begin_export", { width, height });
  for (const [index, tile] of tiles.entries()) {
    await sendTile(tile, scale, (frame) => renderTile(frame, scale, false, lit, settings.audience === "gm", settings.inkSaver));
    onprogress(index + 1, tiles.length);
  }
  const sheets = { paper: settings.paper, landscape: settings.landscape, overlapMm: settings.overlapMm };
  await invoke("finish_print_export", { path, dpi: PRINT_DPI, sheets, grid: settings.grid });
}
