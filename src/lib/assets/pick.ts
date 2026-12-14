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

export const forwardSlashes = (path: string) => path.replaceAll("\\", "/");

// Windows takes either slash, so the same folder can be spelled both ways.
export function sourceFor(path: string, sources: Source[]) {
  const asset = forwardSlashes(path);
  return sources.find((s) => asset.startsWith(`${forwardSlashes(s.path)}/`));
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
