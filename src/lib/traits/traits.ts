import type { LightSettings } from "$lib/lighting/light";
import type { MapDocument } from "$lib/map/document";

// What a thing means in a fight. Blocking terrain stops movement, difficult terrain costs double, and a hazard harms
// whoever enters it.
export type Terrain = "blocks" | "difficult" | "hazard";
export type Cover = "half" | "three-quarters" | "full";

export interface AssetTraits {
  terrain: Terrain | null;
  cover: Cover | null;
  // Stands against a wall, like a torch sconce or a bookcase.
  wallMounted: boolean;
  // The light a placed copy emits, from its center.
  light: StampLight | null;
}

// A light's two points come from where it is drawn, so a stamp's light carries its reach instead, in squares.
export interface StampLight extends LightSettings {
  reach: number;
}

export const terrainNames: Record<Terrain, string> = { blocks: "Blocks movement", difficult: "Difficult", hazard: "Hazard" };

export const coverNames: Record<Cover, string> = {
  half: "Half cover",
  "three-quarters": "Three-quarters cover",
  full: "Full cover",
};

export const noTraits = (): AssetTraits => ({ terrain: null, cover: null, wallMounted: false, light: null });

// Keyed by the asset's key in the map, so the traits travel with the image inside the file.
export function traitsOf(map: MapDocument, asset: string): AssetTraits {
  return map.traits[asset] ?? noTraits();
}
