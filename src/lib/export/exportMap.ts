import { invoke } from "@tauri-apps/api/core";
import type { Rect } from "$lib/edit/box";
import { finishFoundryExport } from "$lib/foundry/foundryExport";
import type { LoopMoment } from "$lib/lighting/animation";
import { blockingStamps, loadOutlines } from "$lib/lighting/outlines";
import { isSeen, pathSolids } from "$lib/lighting/seen";
import type { MapDocument } from "$lib/map/document";
import type { Paper } from "$lib/print/printMap";
import { universalVtt } from "./universalVtt";

export type ExportFormat = "png" | "jpeg" | "webp" | "uvtt" | "foundry" | "webm" | "pdf";

// A GM export keeps everything; a player export leaves out GM-only layers and shows secret doors as plain wall.
export type Audience = "gm" | "player";

export interface ExportSettings {
  format: ExportFormat;
  pixelsPerSquare: number;
  // JPEG only, from 1 to 100.
  quality: number;
  grid: boolean;
  // Lighting in the image suits a plain image or a tabletop without lighting; lights in the file let one that has its
  // own lighting cast them. A map can have both.
  bakeLighting: boolean;
  // UniversalVTT and Foundry only.
  includeLights: boolean;
  // Animated WebM only.
  loopSeconds: number;
  fps: number;
  audience: Audience;
  // Print only.
  paper: Paper;
  landscape: boolean;
  overlapMm: number;
  inkSaver: boolean;
}

// Tabletops expect 70 to 140 pixels per square, and WEBP comes out smaller than PNG without losing anything.
export function defaultExportSettings(): ExportSettings {
  return {
    format: "webp",
    pixelsPerSquare: 140,
    quality: 90,
    grid: false,
    bakeLighting: true,
    includeLights: true,
    loopSeconds: 4,
    fps: 24,
    audience: "player",
    paper: "letter",
    landscape: false,
    overlapMm: 5,
    inkSaver: false,
  };
}

// Null until the first export.
export const loadExportSettings = () => invoke<ExportSettings | null>("export_settings");

export const saveExportSettings = (settings: ExportSettings) => invoke<void>("save_export_settings", { settings });

export type RenderTile = (
  frame: Rect,
  scale: number,
  withGrid: boolean,
  withLighting: boolean,
  withGmOnly: boolean,
  inkSaver: boolean,
  moment?: LoopMoment,
) => Promise<{ pixels: Uint8Array; width: number }>;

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
export async function sendTile(tile: Rect, scale: number, render: (frame: Rect) => ReturnType<RenderTile>) {
  const frame = { x: tile.x / scale, y: tile.y / scale, width: tile.width / scale, height: tile.height / scale };
  const rendered = await render(frame);
  const headers = { x: String(tile.x), y: String(tile.y), width: String(rendered.width) };
  await invoke("export_tile", rendered.pixels, { headers });
}

export async function exportMap(
  map: MapDocument,
  settings: ExportSettings,
  path: string,
  renderTile: RenderTile,
  onprogress: (done: number, total: number) => void,
) {
  const { scale, width, height } = exportSize(map, settings.pixelsPerSquare);
  const tiles = imageTiles(width, height);
  const forGm = settings.audience === "gm";
  await invoke("begin_export", { width, height });
  for (const [index, tile] of tiles.entries()) {
    await sendTile(tile, scale, (frame) => renderTile(frame, scale, settings.grid, settings.bakeLighting, forGm, false));
    onprogress(index + 1, tiles.length);
  }
  if (settings.format === "uvtt" || settings.format === "foundry") {
    const stamps = blockingStamps(map);
    const seen = (await loadOutlines(stamps)).filter((outline, i) => isSeen(map, stamps[i], outline));
    const solids = [...seen, ...pathSolids(map)];
    if (settings.format === "foundry") await finishFoundryExport(map, settings, path, solids);
    else await invoke("finish_vtt_export", { path, vtt: universalVtt(map, settings, solids) });
  } else {
    await invoke("finish_image_export", { path, format: settings.format, quality: settings.quality });
  }
}
