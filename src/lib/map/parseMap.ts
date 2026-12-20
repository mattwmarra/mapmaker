import { createVariant, defaultDropShadow, defaultGrid, type Layer, type MapDocument } from "./document";

// Each step fills in what maps saved before a feature existed lack, so every map ever saved opens as a current one.

// The deep color of the water tool's Lava preset.
const LAVA_DEEP = "#ff8a1f";

export function parseMap(json: string): MapDocument {
  const map = JSON.parse(json);
  if (map.version !== 1) throw new Error(`Unsupported map version: ${map.version}`);
  // Maps saved before grid settings existed open with the defaults.
  map.grid ??= defaultGrid();
  // Maps saved before lighting layers existed hold only stamp layers.
  for (const layer of map.layers) layer.kind ??= "stamps";
  // And before walls and doors.
  map.walls ??= [];
  map.doors ??= [];
  // Lights from before walls could block them keep lighting everything they reach.
  for (const layer of map.layers) if (layer.kind === "lighting") for (const light of layer.lights) light.global ??= true;
  // And lights from before flicker and pulse hold steady, and ones from before they could be turned off are on.
  for (const layer of map.layers) {
    if (layer.kind !== "lighting") continue;
    for (const light of layer.lights) {
      light.flicker ??= 0;
      light.pulse ??= 0;
      // And lights from before stamps carried them stand on their own.
      light.stamp ??= null;
      light.on ??= true;
      light.points ??= [];
    }
  }
  for (const wall of [...map.walls, ...map.doors]) wall.blocksLight ??= true;
  // Layers from before masks show whole.
  for (const layer of map.layers) layer.mask ??= null;
  // Stamps from before they could block light let it through.
  for (const layer of map.layers) if (layer.kind === "stamps") for (const stamp of layer.stamps) stamp.blocksLight ??= false;
  // Layers from before drop shadows open with theirs off, and their stamps cast one once it is turned on.
  for (const layer of map.layers) {
    if (layer.kind !== "stamps") continue;
    layer.dropShadow ??= defaultDropShadow(map.cellSize);
    for (const stamp of layer.stamps) stamp.dropShadow ??= true;
  }
  // And structures from before windows, and rooms from before entrances.
  for (const layer of map.layers) {
    if (layer.kind !== "structure") continue;
    for (const structure of layer.structures) {
      structure.window ??= null;
      structure.windows ??= [];
      for (const room of structure.rooms) room.entrance ??= false;
    }
  }
  // Paths from before they could block light let it through.
  for (const layer of map.layers)
    if (layer.kind === "paths")
      for (const path of layer.paths) path.blocksLight ??= false;
  // Doors from before secret and locked doors are neither.
  const inStructures = (l: Layer) => (l.kind === "structure" ? l.structures.flatMap((s) => s.doors) : []);
  for (const door of [...map.doors, ...map.layers.flatMap(inStructures)]) {
    door.secret ??= false;
    door.locked ??= false;
  }
  // And maps from before trace images.
  map.trace ??= null;
  // And before traits. Water from then is difficult to wade through, except lava, told apart by its glowing middle.
  map.traits ??= {};
  for (const layer of map.layers) {
    if (layer.kind === "paint" || layer.kind === "paths") layer.terrain ??= null;
    if (layer.kind !== "water") continue;
    for (const body of layer.bodies) body.terrain ??= body.deep === LAVA_DEEP ? "hazard" : "difficult";
  }
  // And before textured water.
  for (const layer of map.layers) {
    if (layer.kind === "water") for (const body of layer.bodies) body.pattern ??= null;
  }
  // And maps from before layer groups have none.
  map.groups ??= [];
  for (const layer of map.layers) layer.group ??= null;
  // And maps from before variants show their base map.
  map.variants ??= [createVariant("Base")];
  map.shownVariant ??= map.variants[0].id;
  return map;
}
