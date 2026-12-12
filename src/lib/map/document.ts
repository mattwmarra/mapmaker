export type BlendMode = "normal" | "multiply" | "screen" | "overlay" | "add" | "darken" | "lighten";

export interface Stamp {
  id: string;
  asset: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  flipX: boolean;
  tint: string;
  opacity: number;
}

export interface Layer {
  id: string;
  name: string;
  blendMode: BlendMode;
  opacity: number;
  visible: boolean;
  locked: boolean;
  stamps: Stamp[];
}

// Size is in pixels, so changing cellSize later re-grids the map without moving anything on it.
export interface MapDocument {
  version: 1;
  name: string;
  width: number;
  height: number;
  cellSize: number;
  background: string;
  layers: Layer[];
}

export function newId() {
  return crypto.randomUUID();
}

export function createLayer(name: string): Layer {
  return { id: newId(), name, blendMode: "normal", opacity: 1, visible: true, locked: false, stamps: [] };
}

export function createMap(name: string, widthCells: number, heightCells: number, cellSize = 256): MapDocument {
  return {
    version: 1,
    name,
    width: widthCells * cellSize,
    height: heightCells * cellSize,
    cellSize,
    background: "#e8e1d3",
    layers: [createLayer("Ground")],
  };
}

export function usedAssets(map: MapDocument) {
  return [...new Set(map.layers.flatMap((layer) => layer.stamps.map((stamp) => stamp.asset)))];
}

export function parseMap(json: string): MapDocument {
  const map = JSON.parse(json);
  if (map.version !== 1) throw new Error(`Unsupported map version: ${map.version}`);
  return map;
}
