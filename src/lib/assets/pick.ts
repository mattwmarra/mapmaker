import type { Source } from "./library";

export interface PickedAsset {
  path: string;
  pixelsPerCell: number;
  weight: number;
}

// What the stamp tool places: one library asset, or a group it draws from at random on each click.
export interface Pick {
  groupId: string | null;
  assets: PickedAsset[];
}

export function sourceFor(path: string, sources: Source[]) {
  return sources.find((s) => path.startsWith(s.path) && /^[\\/]/.test(path.slice(s.path.length)));
}

export function drawAsset(pick: Pick, random = Math.random) {
  const total = pick.assets.reduce((sum, a) => sum + a.weight, 0);
  let roll = random() * total;
  for (const asset of pick.assets) {
    roll -= asset.weight;
    if (roll < 0) return asset;
  }
  return pick.assets[pick.assets.length - 1];
}
