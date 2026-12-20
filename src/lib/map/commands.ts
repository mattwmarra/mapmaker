import {
  floorLayer,
  lightingLayer,
  paintLayer,
  pathLayer,
  stampLayer,
  structureLayer,
  waterLayer,
  type Door,
  type DropShadow,
  type FloorArea,
  type Grid,
  type Layer,
  type Light,
  type MapDocument,
  type PaintMark,
  type Path,
  type Stamp,
  type Structure,
  type Wall,
  type WaterBody,
} from "./document";

export interface Command {
  apply(map: MapDocument): void;
  revert(map: MapDocument): void;
}

export type LayerProps = Pick<Layer, "name" | "blendMode" | "opacity" | "visible" | "locked" | "mask" | "group">;
export type StampProps = Omit<Stamp, "id" | "asset">;
export type LightProps = Omit<Light, "id">;
export type WallProps = Omit<Wall, "id">;
export type DoorProps = Omit<Door, "id">;

function findLayer(map: MapDocument, id: string) {
  const layer = map.layers.find((l) => l.id === id);
  if (!layer) throw new Error(`No layer with id ${id}`);
  return layer;
}

function pick<T extends object>(source: T, keys: (keyof T)[]): Partial<T> {
  return Object.fromEntries(keys.map((key) => [key, source[key]])) as Partial<T>;
}

// One undo step for edits that belong together, such as a torch and its light. Undoes them in reverse, so each one
// finds the map as it left it.
export function together(commands: Command[]): Command {
  return {
    apply: (map) => commands.forEach((command) => command.apply(map)),
    revert: (map) => commands.toReversed().forEach((command) => command.revert(map)),
  };
}

// Floor edits replace the layer's areas wholesale, since one stroke can merge, cut or remove any number of them.
export function setFloorAreas(layerId: string, areas: FloorArea[]): Command {
  let previous: FloorArea[];
  return {
    apply: (map) => {
      const layer = floorLayer(map, layerId);
      previous = layer.areas;
      layer.areas = areas;
    },
    revert: (map) => {
      floorLayer(map, layerId).areas = previous;
    },
  };
}

// Like floors, since a stroke is previewed whole on every dab.
export function setPaintMarks(layerId: string, marks: PaintMark[]): Command {
  let previous: PaintMark[];
  return {
    apply: (map) => {
      const layer = paintLayer(map, layerId);
      previous = layer.marks;
      layer.marks = marks;
    },
    revert: (map) => {
      paintLayer(map, layerId).marks = previous;
    },
  };
}

// Like paint, since a path is previewed whole as each point is placed or dragged. The scene redraws a path only when
// its object is replaced, so edits make new paths rather than change them in place.
export function setPaths(layerId: string, paths: Path[]): Command {
  let previous: Path[];
  return {
    apply: (map) => {
      const layer = pathLayer(map, layerId);
      previous = layer.paths;
      layer.paths = paths;
    },
    revert: (map) => {
      pathLayer(map, layerId).paths = previous;
    },
  };
}

// Like floors, since one stroke can join bodies of water or cut one in two.
export function setWaterBodies(layerId: string, bodies: WaterBody[]): Command {
  let previous: WaterBody[];
  return {
    apply: (map) => {
      const layer = waterLayer(map, layerId);
      previous = layer.bodies;
      layer.bodies = bodies;
    },
    revert: (map) => {
      waterLayer(map, layerId).bodies = previous;
    },
  };
}

// Like floors, since adding one room can join structures, cut a door and reshape walls all at once.
export function setStructures(layerId: string, structures: Structure[]): Command {
  let previous: Structure[];
  return {
    apply: (map) => {
      const layer = structureLayer(map, layerId);
      previous = layer.structures;
      layer.structures = structures;
    },
    revert: (map) => {
      structureLayer(map, layerId).structures = previous;
    },
  };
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

export function setAmbient(layerId: string, ambient: string): Command {
  let previous: string;
  return {
    apply: (map) => {
      const layer = lightingLayer(map, layerId);
      previous = layer.ambient;
      layer.ambient = ambient;
    },
    revert: (map) => {
      lightingLayer(map, layerId).ambient = previous;
    },
  };
}

export function updateDropShadow(layerId: string, changes: Partial<DropShadow>): Command {
  let previous: Partial<DropShadow>;
  return {
    apply: (map) => {
      const { dropShadow } = stampLayer(map, layerId);
      previous = pick(dropShadow, Object.keys(changes) as (keyof DropShadow)[]);
      Object.assign(dropShadow, changes);
    },
    revert: (map) => Object.assign(stampLayer(map, layerId).dropShadow, previous),
  };
}

// Stamps and lights are both kept in stacking order on their layer, so the same edits work for either.
export function addItems<T>(list: (map: MapDocument) => T[], items: T[]): Command {
  return {
    apply: (map) => list(map).push(...items),
    // Counted from the start, since splice(-0) would take every item when there were none to add.
    revert: (map) => list(map).splice(list(map).length - items.length),
  };
}

export function removeItems<T extends { id: string }>(list: (map: MapDocument) => T[], itemIds: string[]): Command {
  const ids = new Set(itemIds);
  let removed: { index: number; item: T }[];
  return {
    // Compacts in place, so erasing from a layer of thousands of stamps stays one pass.
    apply: (map) => {
      const items = list(map);
      removed = [];
      let kept = 0;
      items.forEach((item, index) => {
        if (ids.has(item.id)) removed.push({ index, item });
        else items[kept++] = item;
      });
      items.length = kept;
    },
    // Ascending order means each index is already correct by the time it is reinserted.
    revert: (map) => {
      const items = list(map);
      for (const { index, item } of removed) items.splice(index, 0, item);
    },
  };
}

// Moves the items to the top or bottom of the stack, keeping their order among themselves.
function restackItems<T extends { id: string }>(list: (map: MapDocument) => T[], itemIds: string[], front: boolean): Command {
  const ids = new Set(itemIds);
  let previous: T[];
  const replace = (items: T[], order: T[]) => order.forEach((item, index) => (items[index] = item));
  return {
    apply: (map) => {
      const items = list(map);
      previous = [...items];
      const moving = items.filter((item) => ids.has(item.id));
      const staying = items.filter((item) => !ids.has(item.id));
      replace(items, front ? [...staying, ...moving] : [...moving, ...staying]);
    },
    revert: (map) => replace(list(map), previous),
  };
}

export function updateItems<T extends { id: string }>(list: (map: MapDocument) => T[], changes: Map<string, Partial<T>>): Command {
  let previous: Map<string, Partial<T>>;
  return {
    apply: (map) => {
      previous = new Map();
      for (const item of list(map)) {
        const change = changes.get(item.id);
        if (!change) continue;
        previous.set(item.id, pick(item, Object.keys(change) as (keyof T)[]));
        Object.assign(item, change);
      }
    },
    revert: (map) => {
      for (const item of list(map)) {
        const before = previous.get(item.id);
        if (before) Object.assign(item, before);
      }
    },
  };
}

const stampsOf = (layerId: string) => (map: MapDocument) => stampLayer(map, layerId).stamps;
const lightsOf = (layerId: string) => (map: MapDocument) => lightingLayer(map, layerId).lights;

export const addStamps = (layerId: string, stamps: Stamp[]) => addItems(stampsOf(layerId), stamps);
export const removeStamps = (layerId: string, ids: string[]) => removeItems(stampsOf(layerId), ids);
export const restackStamps = (layerId: string, ids: string[], front: boolean) =>
  restackItems(stampsOf(layerId), ids, front);
export const updateStamps = (layerId: string, changes: Map<string, Partial<StampProps>>) =>
  updateItems<Stamp>(stampsOf(layerId), changes);

export const addLights = (layerId: string, lights: Light[]) => addItems(lightsOf(layerId), lights);
export const removeLights = (layerId: string, ids: string[]) => removeItems(lightsOf(layerId), ids);
export const updateLights = (layerId: string, changes: Map<string, Partial<LightProps>>) =>
  updateItems<Light>(lightsOf(layerId), changes);

const walls = (map: MapDocument) => map.walls;
const doors = (map: MapDocument) => map.doors;

export const addWalls = (added: Wall[]) => addItems(walls, added);
export const removeWalls = (ids: string[]) => removeItems(walls, ids);
export const updateWalls = (changes: Map<string, Partial<WallProps>>) => updateItems<Wall>(walls, changes);

export const addDoors = (added: Door[]) => addItems(doors, added);
export const removeDoors = (ids: string[]) => removeItems(doors, ids);
export const updateDoors = (changes: Map<string, Partial<DoorProps>>) => updateItems<Door>(doors, changes);
