import { addLayer } from "$lib/map/commands";
import {
  createFloorLayer,
  createLabelLayer,
  createLightingLayer,
  createPaintLayer,
  createStampLayer,
  createStructureLayer,
  type Layer,
} from "$lib/map/document";
import type { Editor } from "$lib/map/editor";

// How high each kind of layer sits in a map built from the ground up: textures, then the walls standing on them, then
// the props standing in the rooms, then light over everything, and labels above the light so lighting never dims them.
const depth: Record<Layer["kind"], number> = { floor: 0, paint: 0, structure: 1, stamps: 2, lighting: 3, labels: 4 };

function newLayer(kind: Layer["kind"]): Layer {
  switch (kind) {
    case "floor":
      return createFloorLayer("Textures");
    case "paint":
      return createPaintLayer("Paint");
    case "structure":
      return createStructureLayer("Structures");
    case "stamps":
      return createStampLayer("Objects");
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

// The topmost layer of the kinds a mode works on, or a new one of the first kind. A new layer goes above the layers
// that belong under it and below the ones that belong over it, so a texture filled across the map never hides the props
// and lights already placed.
export function layerFor(editor: Editor, kinds: Layer["kind"][]) {
  const layer = topmostLayer(editor.map.layers, kinds);
  if (layer) return layer.id;
  const made = newLayer(kinds[0]);
  const under = editor.map.layers.findLastIndex((l) => depth[l.kind] <= depth[made.kind]);
  editor.run(addLayer(made, under + 1));
  return made.id;
}
