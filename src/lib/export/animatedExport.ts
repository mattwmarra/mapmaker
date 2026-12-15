import { invoke } from "@tauri-apps/api/core";
import type { Rect } from "$lib/edit/box";
import type { MapDocument } from "$lib/map/document";
import { exportSize, imageTiles, sendTile, type ExportSettings, type RenderTile } from "./exportMap";

// Past this a video is slow to encode and heavy for a tabletop to play in the browser, so it starts no larger.
export const ANIMATION_SIZE = 2048;

export const frameCount = (settings: ExportSettings) => settings.loopSeconds * settings.fps;

// The largest pixels per square that keeps the map's longer side within the size a video starts at.
export function fittingPixelsPerSquare(map: MapDocument) {
  return Math.floor((ANIMATION_SIZE * map.cellSize) / Math.max(map.width, map.height));
}

// Each frame renders tile by tile like an image export, and Rust encodes it once its last tile is in. The loop's last
// frame is the one just before its first comes round again. Lighting is always baked in, since it is what moves.
export async function exportAnimation(
  map: MapDocument,
  settings: ExportSettings,
  path: string,
  renderTile: RenderTile,
  onprogress: (done: number, total: number) => void,
  signal: AbortSignal,
) {
  const { scale, width, height } = exportSize(map, settings.pixelsPerSquare);
  const tiles = imageTiles(width, height);
  const frames = frameCount(settings);
  await invoke("begin_export", { width, height });
  await invoke("begin_animated_export", { path, width, height, fps: settings.fps });
  try {
    for (let index = 0; index < frames; index++) {
      const moment = { time: index / settings.fps, loop: settings.loopSeconds };
      const render = (frame: Rect) => renderTile(frame, scale, settings.grid, true, settings.audience === "gm", false, moment);
      for (const tile of tiles) await sendTile(tile, scale, render);
      await invoke("add_animation_frame");
      if (signal.aborted) {
        await invoke("cancel_animated_export");
        return;
      }
      onprogress(index + 1, frames);
    }
    await invoke("finish_animated_export");
  } catch (error) {
    await invoke("cancel_animated_export");
    throw error;
  }
}
