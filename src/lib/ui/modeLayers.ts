import { addLayer } from "$lib/map/commands";
import {
  createFloorLayer,
  createLightingLayer,
  createStructureLayer,
  type Layer,
  type MapDocument,
} from "$lib/map/document";
import type { Editor } from "$lib/map/editor";

// A layer for a mode that needs one the map lacks, and where it goes in the stack: floors at the bottom, structures just
// above the floors so stamp layers can furnish them, and lighting on top. Stamp layers are never made here, since a map
// starts with one, and neither are paint layers, since Paint mode starts on a floor.
function newLayer(map: MapDocument, kind: Layer["kind"]): { layer: Layer; index: number } | null {
  switch (kind) {
    case "floor":
      return { layer: createFloorLayer("Floor"), index: 0 };
    case "structure":
      return { layer: createStructureLayer("Structures"), index: map.layers.findLastIndex((l) => l.kind === "floor") + 1 };
    case "lighting":
      return { layer: createLightingLayer("Lighting"), index: map.layers.length };
    case "stamps":
    case "paint":
      return null;
  }
}

// The topmost layer of a kind, made if the map has none. Stamps always have one, since a map starts with it.
export function layerFor(editor: Editor, kind: Layer["kind"]): string | undefined {
  const layer = editor.map.layers.findLast((l) => l.kind === kind);
  if (layer) return layer.id;
  const made = newLayer(editor.map, kind);
  if (!made) return undefined;
  editor.run(addLayer(made.layer, made.index));
  return made.layer.id;
}
