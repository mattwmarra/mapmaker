import type { LibraryAsset } from "./library";

// Compared a segment at a time, so a folder's subfolders follow it directly instead of after "Rocks-Large".
function byTreeOrder(a: string, b: string) {
  const left = a.split("/");
  const right = b.split("/");
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1;
  }
  return left.length - right.length;
}

// Every ancestor is listed too, so picking a parent folder shows everything beneath it.
export function folderList(assets: LibraryAsset[]) {
  const folders = new Set<string>();
  for (const { folder } of assets) {
    if (!folder) continue;
    const parts = folder.split("/");
    for (let depth = 1; depth <= parts.length; depth++) folders.add(parts.slice(0, depth).join("/"));
  }
  return [...folders].sort(byTreeOrder);
}

// An asset counts toward its own folder and every folder above it.
export function folderCounts(assets: LibraryAsset[]) {
  const counts = new Map<string, number>();
  for (const { folder } of assets) {
    let at = folder;
    while (at) {
      counts.set(at, (counts.get(at) ?? 0) + 1);
      at = at.slice(0, Math.max(0, at.lastIndexOf("/")));
    }
  }
  return counts;
}

export function visibleFolders(folders: string[], expanded: Set<string>) {
  return folders.filter((folder) => {
    const parts = folder.split("/");
    return parts.slice(0, -1).every((_, i) => expanded.has(parts.slice(0, i + 1).join("/")));
  });
}

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

// Natural order, so Barrel_2 comes before Barrel_10. Packs list their files in no useful order, so the scan's is not
// relied on.
export const sortByName = (assets: LibraryAsset[]) => [...assets].sort((a, b) => byName.compare(a.name, b.name));

export function filterAssets(assets: LibraryAsset[], folder: string, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return assets.filter((asset) => {
    const inFolder = !folder || asset.folder === folder || asset.folder.startsWith(`${folder}/`);
    const haystack = `${asset.folder}/${asset.name}`.toLowerCase();
    return inFolder && words.every((word) => haystack.includes(word));
  });
}
