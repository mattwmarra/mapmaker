import { addLayer } from "$lib/map/commands";
import { createFloorLayer, createLightingLayer, createStructureLayer, type Layer } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";

// A layer for a mode that needs one the map lacks. Stamp layers are never made here, since a map starts with one, and
// neither are paint layers, since Paint mode starts on a floor.
function newLayer(kind: Layer["kind"]): Layer | null {
  switch (kind) {
    case "floor":
      return createFloorLayer("Floor");
    case "structure":
      return createStructureLayer("Structures");
    case "lighting":
      return createLightingLayer("Lighting");
    case "stamps":
    case "paint":
      return null;
  }
}

// The topmost layer of a kind, made if the map has none. A made layer goes on top of the stack, where the builder sees
// it land, and can be dragged down from there.
export function layerFor(editor: Editor, kind: Layer["kind"]): string | undefined {
  const layer = editor.map.layers.findLast((l) => l.kind === kind);
  if (layer) return layer.id;
  const made = newLayer(kind);
  if (!made) return undefined;
  editor.run(addLayer(made, editor.map.layers.length));
  return made.id;
}
