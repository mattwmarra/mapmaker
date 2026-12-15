import { message } from "$lib/ui/dialogs";
import { Assets, type Texture } from "pixi.js";
import { assetUrl, importAsset } from "./library";
import type { Pick } from "./pick";

export interface LoadedAsset {
  key: string;
  texture: Texture;
}

// The pixels per square each asset came in at, by its key in the map's store, so art swapped in for it can keep the
// stamp's size. Only assets picked since the app started are known, since a map keeps no record of its sources.
export const importedPixelsPerCell = new Map<string, number>();

// Imports each asset into the map's store and loads its texture. Done on pick rather than on click,
// so the first click places immediately. Assets appear in the returned map as they finish.
export function loadPick(pick: Pick, onload?: (path: string) => void) {
  const loaded = new Map<string, LoadedAsset>();
  Promise.allSettled(
    pick.assets.map(async ({ path, pixelsPerCell }) => {
      const key = await importAsset(path);
      importedPixelsPerCell.set(key, pixelsPerCell);
      loaded.set(path, { key, texture: await Assets.load<Texture>(assetUrl(key)) });
      onload?.(path);
    }),
  ).then((results) => {
    const failed = results.find((r) => r.status === "rejected");
    if (failed) message(String(failed.reason), { title: "Could not load asset", kind: "error" });
  });
  return loaded;
}
