import type { LibraryFolder, Source } from "./library";

// Where a search looks: one source, or a folder inside it with its subfolders. No scope searches the whole library.
export interface Scope {
  source: string;
  folder: string | null;
}

export interface FolderRow extends LibraryFolder {
  depth: number;
  name: string;
  // It has subfolders to show.
  parent: boolean;
  // Left out of searches, by itself or by a folder above it.
  dimmed: boolean;
}

export const sourceName = (path: string) => (path.split(/[\\/]/).at(-1) ?? path).replace(/\.dungeondraft_pack$/i, "");

// Unique across sources, and the same shape as the paths of the assets inside.
export const folderKey = (source: string, folder: string) => `${source}/${folder}`;

// Compared a segment at a time, so a folder's subfolders follow it directly instead of after "Rocks-Large".
function byTreeOrder(a: string, b: string) {
  const left = a.split("/");
  const right = b.split("/");
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1;
  }
  return left.length - right.length;
}

const parentOf = (folder: string) => folder.slice(0, Math.max(0, folder.lastIndexOf("/")));

// The source's own "" and every folder above this one.
function ancestors(folder: string) {
  if (!folder) return [];
  const parts = folder.split("/");
  return ["", ...parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join("/"))];
}

// Each source is a root, listed in library order, showing its folders as far as they are expanded.
export function folderRows(folders: LibraryFolder[], expanded: Set<string>): FolderRow[] {
  const sources = Map.groupBy(folders, (f) => f.source);
  return [...sources].flatMap(([source, inSource]) => {
    const parents = new Set(inSource.filter((f) => f.folder).map((f) => parentOf(f.folder)));
    const excluded = new Set(inSource.filter((f) => f.excluded).map((f) => f.folder));
    return inSource
      .toSorted((a, b) => byTreeOrder(a.folder, b.folder))
      .filter((f) => ancestors(f.folder).every((a) => expanded.has(folderKey(source, a))))
      .map((f) => ({
        ...f,
        depth: f.folder ? f.folder.split("/").length : 0,
        name: f.folder ? f.folder.split("/").at(-1)! : sourceName(source),
        parent: parents.has(f.folder),
        dimmed: f.excluded || ancestors(f.folder).some((a) => excluded.has(a)),
      }));
  });
}

export const scopeLabel = (scope: Scope) => [sourceName(scope.source), ...(scope.folder?.split("/") ?? [])].join(" / ");

// The excluded sources and folders a search of this scope leaves out. Searching one of them directly finds its matches.
export function excludedPlaces(sources: Source[], scope: Scope | null): Scope[] {
  if (!scope) {
    return sources.flatMap<Scope>((s) =>
      s.excluded ? [{ source: s.path, folder: null }] : s.excludedFolders.map((folder) => ({ source: s.path, folder })),
    );
  }
  const inside = (folder: string) => !scope.folder || folder === scope.folder || folder.startsWith(`${scope.folder}/`);
  const source = sources.find((s) => s.path === scope.source);
  return (source?.excludedFolders ?? []).filter(inside).map((folder) => ({ source: scope.source, folder }));
}
