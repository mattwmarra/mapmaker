import { convertFileSrc, invoke } from "@tauri-apps/api/core";

export interface Source {
  path: string;
  pixelsPerCell: number;
}

export interface LibraryAsset {
  path: string;
  name: string;
  folder: string;
}

export const librarySources = () => invoke<Source[]>("library_sources");

export const addLibrarySource = (path: string, pixelsPerCell: number) =>
  invoke<Source[]>("add_library_source", { path, pixelsPerCell });

export const removeLibrarySource = (path: string) => invoke<Source[]>("remove_library_source", { path });

// Objects are placed as stamps, patterns tile across floors, walls repeat along a structure's walls and doors and
// windows sit in them.
export type AssetKind = "objects" | "patterns" | "walls" | "doors" | "windows";

export const scanLibrarySource = (path: string, kind: AssetKind) =>
  invoke<LibraryAsset[]>("scan_library_source", { path, kind });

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
