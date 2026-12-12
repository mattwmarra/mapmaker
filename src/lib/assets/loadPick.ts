import { message } from "@tauri-apps/plugin-dialog";
import { Assets, type Texture } from "pixi.js";
import { assetUrl, importAsset } from "./library";
import type { Pick } from "./pick";

export interface LoadedAsset {
  key: string;
  texture: Texture;
}

// Imports each asset into the map's store and loads its texture. Done on pick rather than on click,
// so the first click places immediately. Assets appear in the returned map as they finish.
export function loadPick(pick: Pick, onload?: (path: string) => void) {
  const loaded = new Map<string, LoadedAsset>();
  Promise.allSettled(
    pick.assets.map(async ({ path }) => {
      const key = await importAsset(path);
      loaded.set(path, { key, texture: await Assets.load<Texture>(assetUrl(key)) });
      onload?.(path);
    }),
  ).then((results) => {
    const failed = results.find((r) => r.status === "rejected");
    if (failed) message(String(failed.reason), { title: "Could not load asset", kind: "error" });
  });
  return loaded;
}
