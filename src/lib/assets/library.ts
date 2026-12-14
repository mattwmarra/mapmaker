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
