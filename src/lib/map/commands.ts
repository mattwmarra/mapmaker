import type { Grid, Layer, MapDocument, Stamp } from "./document";

export interface Command {
  apply(map: MapDocument): void;
  revert(map: MapDocument): void;
}

export type LayerProps = Pick<Layer, "name" | "blendMode" | "opacity" | "visible" | "locked">;
export type StampProps = Omit<Stamp, "id" | "asset">;

function findLayer(map: MapDocument, id: string) {
  const layer = map.layers.find((l) => l.id === id);
  if (!layer) throw new Error(`No layer with id ${id}`);
  return layer;
}

function pick<T extends object>(source: T, keys: (keyof T)[]): Partial<T> {
  return Object.fromEntries(keys.map((key) => [key, source[key]])) as Partial<T>;
}

export function updateGrid(changes: Partial<Grid>): Command {
  let previous: Partial<Grid>;
  return {
    apply: (map) => {
      previous = pick(map.grid, Object.keys(changes) as (keyof Grid)[]);
      Object.assign(map.grid, changes);
    },
    revert: (map) => Object.assign(map.grid, previous),
  };
}

// Stamps keep their pixel positions; only the grid drawn over them changes.
export function setCellSize(cellSize: number): Command {
  let previous: number;
  return {
    apply: (map) => {
      previous = map.cellSize;
      map.cellSize = cellSize;
    },
    revert: (map) => {
      map.cellSize = previous;
    },
  };
}

export function addLayer(layer: Layer, index: number): Command {
  return {
    apply: (map) => map.layers.splice(index, 0, layer),
    revert: (map) => map.layers.splice(index, 1),
  };
}

export function removeLayer(index: number): Command {
  let removed: Layer;
  return {
    apply: (map) => ([removed] = map.layers.splice(index, 1)),
    revert: (map) => map.layers.splice(index, 0, removed),
  };
}

export function moveLayer(from: number, to: number): Command {
  const move = (map: MapDocument, a: number, b: number) => {
    const [layer] = map.layers.splice(a, 1);
    map.layers.splice(b, 0, layer);
  };
  return {
    apply: (map) => move(map, from, to),
    revert: (map) => move(map, to, from),
  };
}

export function updateLayer(layerId: string, changes: Partial<LayerProps>): Command {
  let previous: Partial<LayerProps>;
  return {
    apply: (map) => {
      const layer = findLayer(map, layerId);
      previous = pick(layer, Object.keys(changes) as (keyof LayerProps)[]);
      Object.assign(layer, changes);
    },
    revert: (map) => Object.assign(findLayer(map, layerId), previous),
  };
}

export function addStamps(layerId: string, stamps: Stamp[]): Command {
  const ids = new Set(stamps.map((s) => s.id));
  return {
    apply: (map) => findLayer(map, layerId).stamps.push(...stamps),
    revert: (map) => {
      const layer = findLayer(map, layerId);
      layer.stamps = layer.stamps.filter((s) => !ids.has(s.id));
    },
  };
}

export function removeStamps(layerId: string, stampIds: string[]): Command {
  const ids = new Set(stampIds);
  let removed: { index: number; stamp: Stamp }[];
  return {
    apply: (map) => {
      const layer = findLayer(map, layerId);
      removed = [];
      layer.stamps.forEach((stamp, index) => {
        if (ids.has(stamp.id)) removed.push({ index, stamp });
      });
      layer.stamps = layer.stamps.filter((s) => !ids.has(s.id));
    },
    // Ascending order means each index is already correct by the time it is reinserted.
    revert: (map) => {
      const layer = findLayer(map, layerId);
      for (const { index, stamp } of removed) layer.stamps.splice(index, 0, stamp);
    },
  };
}

export function updateStamps(layerId: string, changes: Map<string, Partial<StampProps>>): Command {
  let previous: Map<string, Partial<StampProps>>;
  return {
    apply: (map) => {
      previous = new Map();
      for (const stamp of findLayer(map, layerId).stamps) {
        const change = changes.get(stamp.id);
        if (!change) continue;
        previous.set(stamp.id, pick(stamp, Object.keys(change) as (keyof StampProps)[]));
        Object.assign(stamp, change);
      }
    },
    revert: (map) => {
      for (const stamp of findLayer(map, layerId).stamps) {
        const before = previous.get(stamp.id);
        if (before) Object.assign(stamp, before);
      }
    },
  };
}
