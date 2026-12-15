import type { Layer } from "$lib/map/document";

export const kindNames: Record<Layer["kind"], string> = {
  stamps: "Stamp layer",
  floor: "Texture layer",
  paint: "Paint layer",
  water: "Water layer",
  paths: "Path layer",
  structure: "Structure layer",
  lighting: "Lighting layer",
  labels: "Label layer",
};
