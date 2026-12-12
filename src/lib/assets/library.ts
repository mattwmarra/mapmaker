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

export const scanLibrarySource = (path: string) => invoke<LibraryAsset[]>("scan_library_source", { path });

export const thumbnailUrl = (path: string) => convertFileSrc(path, "thumb");

// The group being filled from the library, so the browser can star its members.
export interface GroupMarks {
  name: string;
  paths: Set<string>;
}

export const importAsset = (path: string) => invoke<string>("import_asset", { path });

export const assetUrl = (key: string) => convertFileSrc(key, "mapasset");
