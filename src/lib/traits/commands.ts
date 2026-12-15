import type { Command } from "$lib/map/commands";
import type { MapDocument } from "$lib/map/document";
import { traitsOf, type AssetTraits, type Terrain } from "./traits";

// Changes the same traits on every asset given and leaves the rest of each one's traits as they were.
export function updateTraits(assets: string[], change: Partial<AssetTraits>): Command {
  let previous: MapDocument["traits"];
  return {
    apply: (map) => {
      previous = map.traits;
      map.traits = { ...map.traits, ...Object.fromEntries(assets.map((a) => [a, { ...traitsOf(map, a), ...change }])) };
    },
    revert: (map) => {
      map.traits = previous;
    },
  };
}

function terrainLayer(map: MapDocument, id: string) {
  const layer = map.layers.find((l) => l.id === id);
  if (layer?.kind !== "paint" && layer?.kind !== "paths") throw new Error(`No paint or path layer with id ${id}`);
  return layer;
}

export function setLayerTerrain(layerId: string, terrain: Terrain | null): Command {
  let previous: Terrain | null;
  return {
    apply: (map) => {
      const layer = terrainLayer(map, layerId);
      previous = layer.terrain;
      layer.terrain = terrain;
    },
    revert: (map) => {
      terrainLayer(map, layerId).terrain = previous;
    },
  };
}
