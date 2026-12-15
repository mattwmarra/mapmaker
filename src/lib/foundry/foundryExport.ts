import { invoke } from "@tauri-apps/api/core";
import type { Point } from "$lib/canvas/viewport";
import type { ExportSettings } from "$lib/export/exportMap";
import { loadOutlines } from "$lib/lighting/outlines";
import type { MapDocument } from "$lib/map/document";
import { traitsOf } from "$lib/traits/traits";
import { foundryScene } from "./foundryScene";

// Where the image goes under Foundry's Data folder. The zip holds the same folders, so extracting it there puts the image
// where the scene looks for it.
export function imagePath(map: MapDocument) {
  const folder = map.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "map";
  return `mapmaker/${folder}/map.webp`;
}

// Finishes an export whose image is already rendered, writing it and the scene into one zip.
export async function finishFoundryExport(map: MapDocument, settings: ExportSettings, path: string, solids: Point[][]) {
  const slowing = map.layers.flatMap((l) =>
    l.kind === "stamps" && l.visible ? l.stamps.filter((s) => traitsOf(map, s.asset).terrain === "difficult") : [],
  );
  const image = imagePath(map);
  const scene = foundryScene(map, settings, image, solids, await loadOutlines(slowing));
  await invoke("finish_foundry_export", { path, scene, image });
}
