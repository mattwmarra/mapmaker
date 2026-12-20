import type { Command } from "$lib/map/commands";
import { newId, type LightingLayer, type MapDocument, type Variant } from "$lib/map/document";

const lightingLayers = (map: MapDocument) => map.layers.filter((l): l is LightingLayer => l.kind === "lighting");

const doorsInStructures = (map: MapDocument) =>
  map.layers.flatMap((l) => (l.kind === "structure" ? l.structures.flatMap((s) => s.doors) : []));

// What the map shows right now, as a variant.
function captureVariant(map: MapDocument, id: string, name: string): Variant {
  const lighting = lightingLayers(map);
  return {
    id,
    name,
    layers: Object.fromEntries([...map.layers, ...map.groups].map((l) => [l.id, l.visible])),
    lights: Object.fromEntries(lighting.flatMap((l) => l.lights.map((light) => [light.id, light.on]))),
    lighting: Object.fromEntries(lighting.map((l) => [l.id, { ambient: l.ambient, opacity: l.opacity }])),
    doors: Object.fromEntries([...map.doors, ...doorsInStructures(map)].map((d) => [d.id, d.open])),
  };
}

// Anything made after the variant was last shown keeps how it shows now. The scene redraws a structure only when its
// object is replaced, so structures with doors are replaced rather than changed in place.
function showVariantState(map: MapDocument, variant: Variant) {
  for (const group of map.groups) group.visible = variant.layers[group.id] ?? group.visible;
  for (const layer of map.layers) {
    layer.visible = variant.layers[layer.id] ?? layer.visible;
    if (layer.kind === "lighting") {
      Object.assign(layer, variant.lighting[layer.id]);
      for (const light of layer.lights) light.on = variant.lights[light.id] ?? light.on;
    }
    if (layer.kind === "structure") {
      layer.structures = layer.structures.map((s) =>
        s.doors.length === 0 ? s : { ...s, doors: s.doors.map((d) => ({ ...d, open: variant.doors[d.id] ?? d.open })) },
      );
    }
  }
  for (const door of map.doors) door.open = variant.doors[door.id] ?? door.open;
}

// Every change to the variants saves what shows into the variant showing, and may switch to another, so undoing one
// puts back the variants and the whole of what showed.
function changeVariants(change: (map: MapDocument, variants: Variant[]) => Variant[]): Command {
  let previous: { variants: Variant[]; shown: string; state: Variant };
  return {
    apply: (map) => {
      const shown = map.variants.find((v) => v.id === map.shownVariant)!;
      previous = { variants: map.variants, shown: map.shownVariant, state: captureVariant(map, shown.id, shown.name) };
      map.variants = change(map, map.variants.map((v) => (v === shown ? previous.state : v)));
    },
    revert: (map) => {
      map.variants = previous.variants;
      map.shownVariant = previous.shown;
      showVariantState(map, previous.state);
    },
  };
}

export function showVariant(id: string): Command {
  return changeVariants((map, variants) => {
    showVariantState(map, variants.find((v) => v.id === id)!);
    map.shownVariant = id;
    return variants;
  });
}

// A new variant starts as what shows, and shows from then on.
export function addVariant(name: string): Command {
  return changeVariants((map, variants) => {
    const added = captureVariant(map, newId(), name);
    map.shownVariant = added.id;
    return [...variants, added];
  });
}

export function renameVariant(id: string, name: string): Command {
  return changeVariants((_, variants) => variants.map((v) => (v.id === id ? { ...v, name } : v)));
}

// The base map is never removed. Removing the variant that shows goes back to the base map.
export function removeVariant(id: string): Command {
  return changeVariants((map, variants) => {
    if (map.shownVariant === id) {
      showVariantState(map, variants[0]);
      map.shownVariant = variants[0].id;
    }
    return variants.filter((v) => v.id !== id);
  });
}
