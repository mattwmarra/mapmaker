import {
  createFloorLayer,
  createLightingLayer,
  createStructureLayer,
  type Layer,
  type MapDocument,
} from "$lib/map/document";

// A layer for a mode that needs one the map lacks, and where it goes in the stack: floors at the bottom, structures just
// above the floors so stamp layers can furnish them, and lighting on top. Stamp layers are never made here, since a map
// starts with one.
export function newLayer(map: MapDocument, kind: Layer["kind"]): { layer: Layer; index: number } | null {
  switch (kind) {
    case "floor":
      return { layer: createFloorLayer("Floor"), index: 0 };
    case "structure":
      return { layer: createStructureLayer("Structures"), index: map.layers.findLastIndex((l) => l.kind === "floor") + 1 };
    case "lighting":
      return { layer: createLightingLayer("Lighting"), index: map.layers.length };
    case "stamps":
      return null;
  }
}
