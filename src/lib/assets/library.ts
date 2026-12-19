import { convertFileSrc, invoke } from "@tauri-apps/api/core";

// Objects are placed as stamps, patterns tile across floors, paths run along a drawn curve, walls repeat along a
// structure's walls and doors and windows sit in them.
export type AssetKind = "objects" | "patterns" | "paths" | "walls" | "doors" | "windows";

// What the library sorts an image as. Terrain blends softly in paint layers; other covers DungeonDraft's lights and
// tilesets, which no tool uses.
export type Category = AssetKind | "terrain" | "other";

export interface Source {
  path: string;
  pixelsPerCell: number;
  // The kinds set on folders, keyed by the folder inside the source and "" for the source itself.
  folderKinds: Record<string, Category>;
  // Left out of searches across the whole library, though still searchable on its own.
  excluded: boolean;
  // Folders inside the source left out the same way, their subfolders with them.
  excludedFolders: string[];
}

export interface LibraryAsset {
  path: string;
  name: string;
  folder: string;
  category: Category;
}

export const librarySources = () => invoke<Source[]>("library_sources");

export const addLibrarySource = (path: string, pixelsPerCell: number) =>
  invoke<Source[]>("add_library_source", { path, pixelsPerCell });

export const removeLibrarySource = (path: string) => invoke<Source[]>("remove_library_source", { path });

export const setFolderKind = (path: string, folder: string, kind: AssetKind | null) =>
  invoke<Source[]>("set_folder_kind", { path, folder, kind });

export const scanLibrarySource = (path: string) => invoke<LibraryAsset[]>("scan_library_source", { path });

// Assets that are gone from the library are left out.
export const findLibraryAssets = (paths: string[]) => invoke<LibraryAsset[]>("find_library_assets", { paths });

export interface PackTag {
  name: string;
  paths: string[];
}

// DungeonDraft groups tags into sets, such as a Furniture set holding Beds, Chairs and Tables.
export interface PackTags {
  tags: PackTag[];
  sets: { name: string; tags: string[] }[];
}

export const isPack = (path: string) => /.dungeondraft_pack$/i.test(path);

export const packTags = (path: string) => invoke<PackTags>("pack_tags", { path });

export const thumbnailUrl = (path: string) => convertFileSrc(path, "thumb");

// The group being filled from the library, so the browser can star its members.
export interface GroupMarks {
  name: string;
  paths: Set<string>;
}

export const importAsset = (path: string) => invoke<string>("import_asset", { path });

export const assetUrl = (key: string) => convertFileSrc(key, "mapasset");

// A search across the library. Plain words must all match; "size:2x3" keeps one footprint, "-word" leaves out what
// matches it and "pack:name" keeps sources whose name holds it.
export interface LibraryQuery {
  categories: Category[];
  query: string;
  // One source, which searches it even when excluded. Null searches every source that is not excluded.
  source: string | null;
  // A folder inside that source, its subfolders included. Needs a source.
  folder: string | null;
  sort: "relevance" | "name" | "recent";
  // Recently used paths, most recent first, which the recent sort puts ahead of the rest.
  recent: string[];
  // One result per family of variants, such as the A1 to A31 of a vine, rather than one per image.
  collapse: boolean;
}

export interface FoundAsset extends LibraryAsset {
  source: string;
  // The footprint from the name, such as "2x3", when it has one.
  size: string | null;
  // How many images the family holds when collapsed, otherwise 1.
  variants: number;
}

export interface LibraryPage {
  total: number;
  assets: FoundAsset[];
  // Matches left out because their source or folder is excluded, so an empty search can say where to look.
  excludedMatches: number;
  // The index is still being built, so the results may be incomplete.
  indexing: boolean;
}

export interface LibraryFolder {
  source: string;
  // "" for the source itself.
  folder: string;
  count: number;
  excluded: boolean;
}

export const searchLibrary = (query: LibraryQuery, offset: number, limit: number) =>
  invoke<LibraryPage>("search_library", { query, offset, limit });

// Every image in the family the asset belongs to, in name order.
export const assetVariants = (path: string, categories: Category[]) =>
  invoke<FoundAsset[]>("asset_variants", { path, categories });

// The folders holding assets of these categories, in every source, with how many each holds below it.
export const libraryFolders = (categories: Category[]) => invoke<LibraryFolder[]>("library_folders", { categories });

// The paths of a search from one result to another, both included, for Shift selecting.
export const libraryRange = (query: LibraryQuery, from: string, to: string) =>
  invoke<string[]>("library_range", { query, from, to });

export const setSourceExcluded = (path: string, excluded: boolean) =>
  invoke<Source[]>("set_source_excluded", { path, excluded });

export const setFolderExcluded = (path: string, folder: string, excluded: boolean) =>
  invoke<Source[]>("set_folder_excluded", { path, folder, excluded });

export const rescanLibrarySource = (path: string) => invoke<void>("rescan_library_source", { path });

// Sent whenever the index changes, such as when a source finishes indexing, so open searches run again.
export const LIBRARY_CHANGED = "library-changed";
