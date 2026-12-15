import type { LoadedAsset } from "$lib/assets/loadPick";
import { drawAsset, type Pick } from "$lib/assets/pick";
import type { Point } from "$lib/canvas/viewport";
import { stampLayer, type MapDocument, type Stamp } from "$lib/map/document";
import { createStamp, stampScale } from "$lib/stamps/stamp";
import { roundRandomly, scatterPoints, seededRandom, variation, type ScatterSettings } from "./scatter";

export interface Dab {
  at: Point;
  radius: number;
}

// Everything a scatter stroke needs to lay its stamps again, along the same path with other settings or another seed.
export interface ScatterStroke {
  layerId: string;
  pick: Pick;
  loaded: ReadonlyMap<string, LoadedAsset>;
  placeScale: number;
  settings: ScatterSettings;
  seed: number;
  dabs: Dab[];
}

export const randomSeed = () => Math.floor(Math.random() * 100000);

// The stamps one dab adds, kept clear of the existing stamps by the spacing.
export function dabStamps(map: MapDocument, stroke: ScatterStroke, index: number, existing: Point[], random: () => number) {
  const { at, radius } = stroke.dabs[index];
  const { settings, pick, loaded } = stroke;
  const cell = map.cellSize;
  // The first dab covers its whole circle; each later one adds the band swept since the dab before.
  const area = index === 0 ? Math.PI * radius * radius : 2 * radius * radius;
  const count = roundRandomly((settings.density * area) / (cell * cell), random);
  const spots = scatterPoints(at, radius, count, settings.spacing * cell, existing, random).filter(
    (s) => s.x >= 0 && s.y >= 0 && s.x <= map.width && s.y <= map.height,
  );
  const stamps: Stamp[] = [];
  for (const spot of spots) {
    const drawn = drawAsset(pick, random);
    const asset = loaded.get(drawn.path);
    if (!asset) continue;
    const { scale, ...varied } = variation(settings, random);
    const size = stampScale(cell, drawn.pixelsPerCell) * stroke.placeScale * scale;
    stamps.push({ ...createStamp(asset.key, spot, size), ...varied, blocksLight: settings.blocksLight });
  }
  return stamps;
}

// Lays the whole stroke on the map as it is without it. The seed makes the same settings lay the same stamps the brush
// did.
export function strokeStamps(map: MapDocument, stroke: ScatterStroke) {
  const random = seededRandom(stroke.seed);
  const others = stampLayer(map, stroke.layerId).stamps;
  const placed: Stamp[] = [];
  for (let i = 0; i < stroke.dabs.length; i++) placed.push(...dabStamps(map, stroke, i, [...others, ...placed], random));
  return placed;
}
