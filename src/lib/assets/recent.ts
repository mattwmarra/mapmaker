import { invoke } from "@tauri-apps/api/core";
import type { AssetKind, LibraryAsset } from "./library";
import { forwardSlashes } from "./pick";

export type AssetSort = "name" | "recent";

export interface Recent {
  sort: AssetSort;
  // Newest first.
  kinds: Partial<Record<AssetKind, string[]>>;
}

export const recentLimit = 50;

export const loadRecent = () => invoke<Recent>("recent_assets");

export const saveRecent = (recent: Recent) => invoke<void>("save_recent_assets", { recent });

// Picking an asset again moves it to the front rather than listing it twice, however its slashes are spelled.
export function addRecent(paths: string[], path: string) {
  const key = forwardSlashes(path);
  return [path, ...paths.filter((p) => forwardSlashes(p) !== key)].slice(0, recentLimit);
}

// Recently used assets lead, from whichever source, followed by the rest of the listing in its own order.
export function recentFirst(recent: LibraryAsset[], assets: LibraryAsset[]) {
  const used = new Set(recent.map((a) => forwardSlashes(a.path)));
  return [...recent, ...assets.filter((a) => !used.has(forwardSlashes(a.path)))];
}
