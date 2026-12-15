import { addLayer } from "$lib/map/commands";
import {
  createFloorLayer,
  createLabelLayer,
  createLightingLayer,
  createPaintLayer,
  createPathLayer,
  createStampLayer,
  createStructureLayer,
  createWaterLayer,
  type Layer,
  type MapDocument,
} from "$lib/map/document";
import type { Editor } from "$lib/map/editor";

// How high each kind of layer sits in a map built from the ground up: the ground's textures, then the rooms built on
// them, then the paint, water and paths laid over both, which the rooms' walls still stand over, then the props, then
// light over everything, and labels above the light so lighting never dims them.
const depth: Record<Layer["kind"], number> = {
  floor: 0,
  structure: 1,
  paint: 2,
  water: 3,
  paths: 4,
  stamps: 5,
  lighting: 6,
  labels: 7,
};

function newLayer(kind: Layer["kind"], cellSize: number): Layer {
  switch (kind) {
    case "floor":
      return createFloorLayer("Textures");
    case "paint":
      return createPaintLayer("Paint");
    case "water":
      return createWaterLayer("Water");
    case "paths":
      return createPathLayer("Paths");
    case "structure":
      return createStructureLayer("Structures");
    case "stamps":
      return createStampLayer("Objects", cellSize);
    case "lighting":
      return createLightingLayer("Lighting");
    case "labels":
      return createLabelLayer("Labels");
  }
}

// Hidden and locked layers are left out, since the builder put them away or made them safe from edits.
export function topmostLayer(layers: Layer[], kinds: Layer["kind"][]) {
  return layers.findLast((l) => kinds.includes(l.kind) && l.visible && !l.locked);
}

// A new layer goes above the layers that belong under it and below the ones that belong over it, so a texture filled
// across the map never hides the props and lights already placed. Left for the caller to run, so it can land in the
// same undo step as what goes on it.
export function addLayerOf(map: MapDocument, kind: Layer["kind"]) {
  const made = newLayer(kind, map.cellSize);
  const under = map.layers.findLastIndex((l) => depth[l.kind] <= depth[made.kind]);
  return { id: made.id, command: addLayer(made, under + 1) };
}

// The topmost layer of the kinds a mode works on, or a new one of the first kind.
export function layerFor(editor: Editor, kinds: Layer["kind"][]) {
  const layer = topmostLayer(editor.map.layers, kinds);
  if (layer) return layer.id;
  const made = addLayerOf(editor.map, kinds[0]);
  editor.run(made.command);
  return made.id;
}
