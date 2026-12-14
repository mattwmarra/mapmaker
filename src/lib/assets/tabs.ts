import type { StructureTool } from "$lib/structures/structureMode.svelte";
import type { Mode } from "$lib/ui/modes";
import type { AssetKind, Category, LibraryAsset } from "./library";

// A kind of art the browser offers, and the categories of image that can be picked as it.
export interface AssetTab {
  kind: AssetKind;
  label: string;
  categories: Category[];
}

export const objectsTab: AssetTab = { kind: "objects", label: "Objects", categories: ["objects"] };
// Paint layers blend softly, which is what terrain is drawn for.
export const texturesTab: AssetTab = { kind: "patterns", label: "Textures", categories: ["patterns", "terrain"] };
export const floorsTab: AssetTab = { kind: "patterns", label: "Floors", categories: ["patterns"] };
export const pathsTab: AssetTab = { kind: "paths", label: "Paths", categories: ["paths"] };
const wallsTab: AssetTab = { kind: "walls", label: "Walls", categories: ["walls"] };
const doorsTab: AssetTab = { kind: "doors", label: "Doors", categories: ["doors"] };
const windowsTab: AssetTab = { kind: "windows", label: "Windows", categories: ["windows"] };

export const structureTabs = [floorsTab, wallsTab, doorsTab, windowsTab];

const toolKinds: Record<StructureTool, AssetKind[]> = {
  select: ["patterns", "walls", "doors", "windows"],
  room: ["patterns", "walls"],
  door: ["doors"],
  window: ["windows"],
  floor: ["patterns"],
  walls: [],
};

// The structure editor can send the browser to any art of a picked structure, so that tab joins the tool's own. Paint
// mode offers path art while drawing paths.
export function assetTabs(mode: Mode, tool: StructureTool, browsing: AssetKind, drawingPaths = false): AssetTab[] {
  if (mode === "paint") return [drawingPaths ? pathsTab : texturesTab];
  if (mode !== "structure") return [objectsTab];
  const kinds = toolKinds[tool];
  if (kinds.length === 0) return [];
  return structureTabs.filter((t) => kinds.includes(t.kind) || t.kind === browsing);
}

export const inTab = (assets: LibraryAsset[], tab: AssetTab) => assets.filter((a) => tab.categories.includes(a.category));
