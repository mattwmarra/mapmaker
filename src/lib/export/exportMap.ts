import { invoke } from "@tauri-apps/api/core";
import type { Rect } from "$lib/edit/box";
import type { MapDocument } from "$lib/map/document";
import { universalVtt } from "./universalVtt";

export type ExportFormat = "png" | "jpeg" | "webp" | "uvtt";

export interface ExportSettings {
  format: ExportFormat;
  pixelsPerSquare: number;
  // JPEG only, from 1 to 100.
  quality: number;
  grid: boolean;
}

export type RenderTile = (frame: Rect, scale: number, withGrid: boolean) => Promise<{ pixels: Uint8Array; width: number }>;

// Small enough for any GPU's texture limit, and few enough tiles that sending them costs little.
const TILE_SIZE = 2048;

export function exportSize(map: MapDocument, pixelsPerSquare: number) {
  const scale = pixelsPerSquare / map.cellSize;
  return { scale, width: Math.round(map.width * scale), height: Math.round(map.height * scale) };
}

export function imageTiles(width: number, height: number, size = TILE_SIZE): Rect[] {
  const tiles: Rect[] = [];
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      tiles.push({ x, y, width: Math.min(size, width - x), height: Math.min(size, height - y) });
    }
  }
  return tiles;
}

// Tiles go to Rust as they render, so the whole image is only ever held there, once.
export async function exportMap(
  map: MapDocument,
  settings: ExportSettings,
  path: string,
  renderTile: RenderTile,
  onprogress: (done: number, total: number) => void,
) {
  const { scale, width, height } = exportSize(map, settings.pixelsPerSquare);
  const tiles = imageTiles(width, height);
  await invoke("begin_export", { width, height });
  for (const [index, tile] of tiles.entries()) {
    const frame = { x: tile.x / scale, y: tile.y / scale, width: tile.width / scale, height: tile.height / scale };
    const rendered = await renderTile(frame, scale, settings.grid);
    const headers = { x: String(tile.x), y: String(tile.y), width: String(rendered.width) };
    await invoke("export_tile", rendered.pixels, { headers });
    onprogress(index + 1, tiles.length);
  }
  if (settings.format === "uvtt") {
    await invoke("finish_vtt_export", { path, vtt: universalVtt(map, settings.pixelsPerSquare) });
  } else {
    await invoke("finish_image_export", { path, format: settings.format, quality: settings.quality });
  }
}
