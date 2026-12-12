import type { LibraryAsset } from "./library";

// Every ancestor is listed too, so picking a parent folder shows everything beneath it.
export function folderList(assets: LibraryAsset[]) {
  const folders = new Set<string>();
  for (const { folder } of assets) {
    if (!folder) continue;
    const parts = folder.split("/");
    for (let depth = 1; depth <= parts.length; depth++) folders.add(parts.slice(0, depth).join("/"));
  }
  return [...folders].sort();
}

export function filterAssets(assets: LibraryAsset[], folder: string, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return assets.filter((asset) => {
    const inFolder = !folder || asset.folder === folder || asset.folder.startsWith(`${folder}/`);
    const haystack = `${asset.folder}/${asset.name}`.toLowerCase();
    return inFolder && words.every((word) => haystack.includes(word));
  });
}
