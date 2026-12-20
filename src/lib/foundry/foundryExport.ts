import { invoke } from "@tauri-apps/api/core";
import type { Point } from "$lib/canvas/viewport";
import type { ExportSettings } from "$lib/export/exportMap";
import { loadOutlines } from "$lib/lighting/outlines";
import { layerShown, type MapDocument } from "$lib/map/document";
import { traitsOf } from "$lib/traits/traits";
import { foundryScene, sceneFolder } from "./foundryScene";

// Finishes an export whose image is already rendered, writing it and the scene into one zip.
export async function finishFoundryExport(map: MapDocument, settings: ExportSettings, path: string, solids: Point[][]) {
  const slowing = map.layers.flatMap((l) =>
    l.kind === "stamps" && layerShown(map, l) ? l.stamps.filter((s) => traitsOf(map, s.asset).terrain === "difficult") : [],
  );
  const scene = foundryScene(map, settings, sceneFolder(path), solids, await loadOutlines(slowing));
  await invoke("finish_foundry_export", { path, scene, imagePath: scene.background.src });
}
