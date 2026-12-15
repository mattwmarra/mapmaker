import type { Trace } from "$lib/trace/trace";
import type { AssetTraits, Terrain } from "$lib/traits/traits";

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
  // Casts a shadow from local lights, from the outline of its image.
  blocksLight: boolean;
  // Casts its layer's drop shadow when the layer has one turned on. Images with a shadow already drawn in can opt out.
  dropShadow: boolean;
}

export type LightShape = "circle" | "line" | "cone" | "gradient" | "edge";

// Every shape is set by two points: a circle's center and edge, a line's ends, a cone's origin and tip,
// a gradient's full-strength start and faded end, and an edge's start and the way it casts.
export interface Light {
  id: string;
  shape: LightShape;
  // Shadows darken the light map instead of brightening it.
  shadow: boolean;
  color: string;
  intensity: number;
  // Share of the reach over which the light fades out.
  softness: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  // How far a line light reaches to either side, in map pixels.
  width: number;
  // A cone's full angle, in degrees.
  spread: number;
  // An edge's drawn line, such as the top of a cliff, as offsets from its start so it moves along with the start. It
  // shines or shades from the line toward its end, as far as its width. Empty for every other shape.
  points: { x: number; y: number }[];
  // Global light, like the sun, ignores walls; local light, like a fireplace, is stopped by walls that block light.
  global: boolean;
  // From 0 for steady to 1: a torch's quick flicker, and a slow breathing like magic. Exported only in animations.
  flicker: number;
  pulse: number;
  // The stamp that carries it, such as a torch. It moves, copies and goes away with the stamp.
  stamp: string | null;
  // A light turned off stays on the map for the variants that turn it on.
  on: boolean;
}

// Walls and doors only tell a virtual tabletop what blocks sight and movement; they are never drawn into the map image.
export interface Wall {
  id: string;
  // A closed wall repeats its first point at the end.
  points: { x: number; y: number }[];
  blocksLight: boolean;
}

export interface Door {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  // An open door lets light through whether or not it blocks light when closed.
  open: boolean;
  blocksLight: boolean;
  // A secret door shows to players as plain wall. A locked door is still just a closed door to light and sight.
  secret: boolean;
  locked: boolean;
}

interface LayerBase {
  id: string;
  name: string;
  blendMode: BlendMode;
  opacity: number;
  visible: boolean;
  locked: boolean;
  mask: LayerMask | null;
}

// Like a Photoshop layer mask: what of the layer shows, painted in soft strokes over a start of all shown or all hidden.
// Strokes are kept rather than flattened, so the mask stays sharp at any zoom and inverts exactly.
export interface LayerMask {
  // Turned off, the whole layer shows and the strokes wait to be turned back on.
  on: boolean;
  shows: boolean;
  strokes: MaskStroke[];
}

export interface MaskStroke {
  id: string;
  shape: Shape;
  hides: boolean;
  // In map pixels, like a paint mark's.
  softness: number;
  opacity: number;
}

// A soft shadow on the ground under every stamp on a layer, as if lit from one side. Distance and softness are in map
// pixels.
export interface DropShadow {
  on: boolean;
  // The way the shadow falls, in degrees clockwise from the right.
  angle: number;
  distance: number;
  softness: number;
  opacity: number;
}

export interface StampLayer extends LayerBase {
  kind: "stamps";
  stamps: Stamp[];
  dropShadow: DropShadow;
}

// Draws a light map: the ambient color everywhere, brightened by lights and darkened by shadows.
// Multiplying it over the layers below lights the map without washing out its colors.
export interface LightingLayer extends LayerBase {
  kind: "lighting";
  ambient: string;
  lights: Light[];
}

// Rings of [x, y] map pixels. The first ring of each polygon is its outline and any after it are holes.
export type Shape = [number, number][][][];

// One pattern tiled across a shape. The tiling is anchored to the map, so it runs on unbroken from one part of the
// shape to the next, the way floorboards run through a doorway.
export interface FloorArea {
  id: string;
  pattern: string;
  // Map pixels per pattern pixel.
  scale: number;
  shape: Shape;
}

// Painting a pattern replaces whatever floor was under it, so a floor layer's areas never overlap.
export interface FloorLayer extends LayerBase {
  kind: "floor";
  areas: FloorArea[];
}

// One soft stroke or fill, drawn over the marks before it. Softness is how far its edge fades, in map pixels. A mark
// with no pattern erases the marks under it instead.
export interface PaintMark {
  id: string;
  pattern: Look | null;
  shape: Shape;
  softness: number;
  opacity: number;
}

// Paint blends patterns into each other with soft edges, where a floor layer's crisp areas only ever replace each other.
export interface PaintLayer extends LayerBase {
  kind: "paint";
  marks: PaintMark[];
  // Covers everything painted on the layer, such as mud or rubble.
  terrain: Terrain | null;
}

// An image as laid on the map: its asset key, and map pixels per image pixel.
export interface Look {
  asset: string;
  scale: number;
}

export interface Room {
  id: string;
  shape: Shape;
  // Unfilled until a pattern is picked.
  floor: Look | null;
  // Where the players come in. The flow view counts distances from these and from doors out of every room.
  entrance: boolean;
}

// Its ends lie on one of the structure's walls, where it replaces the wall between them.
export interface StructureDoor {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  open: boolean;
  secret: boolean;
  locked: boolean;
}

// Sits in a wall like a door, but never blocks sight or light.
export interface StructureWindow {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

// Rooms that share their walls. Walls run along every room's edge, once where two rooms meet, and always block sight.
export interface Structure {
  id: string;
  rooms: Room[];
  // A plain line until wall art is picked, a door is just its opening until door art is picked, and a window a thin
  // pane until window art is.
  wall: Look | null;
  door: Look | null;
  window: Look | null;
  doors: StructureDoor[];
  windows: StructureWindow[];
}

// Rooms never overlap, within a structure or across the layer's structures.
export interface StructureLayer extends LayerBase {
  kind: "structure";
  structures: Structure[];
}

// Path art, such as a road or a fence, repeated along a line through the points as a strip the width given, in map
// pixels. The art keeps its proportions, so a wider strip repeats it less often. A smooth path curves through its
// points; a closed one runs from its last point back to its first.
export interface Path {
  id: string;
  asset: string;
  points: { x: number; y: number }[];
  width: number;
  smooth: boolean;
  closed: boolean;
  // An open path fades in and out over its ends, so it blends into the ground instead of stopping square.
  fadeEnds: boolean;
  // Casts shadows from local lights, like a wall running along it.
  blocksLight: boolean;
}

export interface PathLayer extends LayerBase {
  kind: "paths";
  paths: Path[];
  // Covers every path on the layer, such as a hedge that blocks or a stream that is difficult.
  terrain: Terrain | null;
}

export type LabelFont = "serif" | "fantasy" | "handwritten" | "plain";

// Text on the map, such as a room number or a place name. Its point is the middle of its left edge, center or right
// edge, by how it is aligned, and its size is the font size in map pixels.
export interface Label {
  id: string;
  text: string;
  x: number;
  y: number;
  size: number;
  rotation: number;
  font: LabelFont;
  color: string;
  // Traced around every letter, in map pixels, so the text reads over any part of the map. A width of 0 leaves none.
  outline: { color: string; width: number };
  align: "left" | "center" | "right";
}

// A GM-only layer holds notes for the game master, which an image export leaves out unless asked to keep them.
export interface LabelLayer extends LayerBase {
  kind: "labels";
  gmOnly: boolean;
  labels: Label[];
}

// How a body of water looks: shallow at its shore, deepening toward the middle over the shore's width, in map pixels.
export interface WaterLook {
  deep: string;
  shallow: string;
  shore: number;
  // A soft light line along the shore.
  foam: boolean;
  // Light rippling over the bed, brightest in the shallows.
  ripples: boolean;
  // Wading is difficult and lava is a hazard, so each body keeps its own.
  terrain: Terrain | null;
}

// One unbroken stretch of water. Water drawn onto a body it touches joins it.
export interface WaterBody extends WaterLook {
  id: string;
  shape: Shape;
}

export interface WaterLayer extends LayerBase {
  kind: "water";
  bodies: WaterBody[];
}

export type Layer =
  | StampLayer
  | LightingLayer
  | FloorLayer
  | PaintLayer
  | WaterLayer
  | PathLayer
  | StructureLayer
  | LabelLayer;

export type GridStyle = "solid" | "dashed" | "dotted";

// Weight and spacing are in map pixels, so the grid exports at the same thickness it shows on screen.
export interface Grid {
  visible: boolean;
  style: GridStyle;
  weight: number;
  spacing: number;
  color: string;
  opacity: number;
}

// One version of the map, such as by night or with the vault open. Variants share the map's walls, rooms and stamps,
// so one only holds what shows, by id: whether each layer is visible, each light on and each door open, and each
// lighting layer's ambient color and darkness, which is the layer's opacity.
export interface Variant {
  id: string;
  name: string;
  layers: Record<string, boolean>;
  lights: Record<string, boolean>;
  lighting: Record<string, { ambient: string; opacity: number }>;
  doors: Record<string, boolean>;
}

// Size is in pixels, so changing cellSize later re-grids the map without moving anything on it.
export interface MapDocument {
  version: 1;
  name: string;
  width: number;
  height: number;
  cellSize: number;
  background: string;
  grid: Grid;
  layers: Layer[];
  walls: Wall[];
  doors: Door[];
  trace: Trace | null;
  // By asset key, for the assets given any. Keys are hashes of the image, so they stay put whichever pack it came from.
  traits: Record<string, AssetTraits>;
  // The first is the base map. The map shows one variant at a time, and edits made to what shows belong to it.
  variants: Variant[];
  shownVariant: string;
}

export function defaultGrid(): Grid {
  return { visible: true, style: "solid", weight: 3, spacing: 32, color: "#000000", opacity: 0.35 };
}

export function newId() {
  return crypto.randomUUID();
}

export function createVariant(name: string): Variant {
  return { id: newId(), name, layers: {}, lights: {}, lighting: {}, doors: {} };
}

// Light from the top left, casting a shadow about as long and as soft as hand-drawn battlemaps fake.
export function defaultDropShadow(cellSize: number): DropShadow {
  return { on: false, angle: 45, distance: Math.round(cellSize / 16), softness: Math.round(cellSize / 10), opacity: 0.5 };
}

export function createStampLayer(name: string, cellSize: number): StampLayer {
  return {
    id: newId(),
    kind: "stamps",
    name,
    blendMode: "normal",
    opacity: 1,
    visible: true,
    locked: false,
    mask: null,
    stamps: [],
    dropShadow: defaultDropShadow(cellSize),
  };
}

export function createLightingLayer(name: string): LightingLayer {
  return {
    id: newId(),
    kind: "lighting",
    name,
    // Overlay on mid grey leaves the map exactly as drawn, so lights only brighten and shadows only darken, with no tint.
    blendMode: "overlay",
    opacity: 1,
    visible: true,
    locked: false,
    mask: null,
    ambient: "#808080",
    lights: [],
  };
}

export function createFloorLayer(name: string): FloorLayer {
  return { id: newId(), kind: "floor", name, blendMode: "normal", opacity: 1, visible: true, locked: false, mask: null, areas: [] };
}

export function createPaintLayer(name: string): PaintLayer {
  return {
    id: newId(),
    kind: "paint",
    name,
    blendMode: "normal",
    opacity: 1,
    visible: true,
    locked: false,
    mask: null,
    marks: [],
    terrain: null,
  };
}

export function createPathLayer(name: string): PathLayer {
  return {
    id: newId(),
    kind: "paths",
    name,
    blendMode: "normal",
    opacity: 1,
    visible: true,
    locked: false,
    mask: null,
    paths: [],
    terrain: null,
  };
}

export function createWaterLayer(name: string): WaterLayer {
  return { id: newId(), kind: "water", name, blendMode: "normal", opacity: 1, visible: true, locked: false, mask: null, bodies: [] };
}

export function createStructureLayer(name: string): StructureLayer {
  return {
    id: newId(),
    kind: "structure",
    name,
    blendMode: "normal",
    opacity: 1,
    visible: true,
    locked: false,
    mask: null,
    structures: [],
  };
}

export function createLabelLayer(name: string): LabelLayer {
  return {
    id: newId(),
    kind: "labels",
    name,
    blendMode: "normal",
    opacity: 1,
    visible: true,
    locked: false,
    mask: null,
    gmOnly: false,
    labels: [],
  };
}

export function createMap(name: string, widthCells: number, heightCells: number, cellSize = 256): MapDocument {
  const base = createVariant("Base");
  return {
    version: 1,
    name,
    width: widthCells * cellSize,
    height: heightCells * cellSize,
    cellSize,
    background: "#e8e1d3",
    grid: defaultGrid(),
    layers: [createStampLayer("Ground", cellSize)],
    walls: [],
    doors: [],
    trace: null,
    traits: {},
    variants: [base],
    shownVariant: base.id,
  };
}

export function stampLayer(map: MapDocument, id: string) {
  const layer = map.layers.find((l) => l.id === id);
  if (layer?.kind !== "stamps") throw new Error(`No stamp layer with id ${id}`);
  return layer;
}

export function lightingLayer(map: MapDocument, id: string) {
  const layer = map.layers.find((l) => l.id === id);
  if (layer?.kind !== "lighting") throw new Error(`No lighting layer with id ${id}`);
  return layer;
}

export function floorLayer(map: MapDocument, id: string) {
  const layer = map.layers.find((l) => l.id === id);
  if (layer?.kind !== "floor") throw new Error(`No floor layer with id ${id}`);
  return layer;
}

export function paintLayer(map: MapDocument, id: string) {
  const layer = map.layers.find((l) => l.id === id);
  if (layer?.kind !== "paint") throw new Error(`No paint layer with id ${id}`);
  return layer;
}

export function pathLayer(map: MapDocument, id: string) {
  const layer = map.layers.find((l) => l.id === id);
  if (layer?.kind !== "paths") throw new Error(`No path layer with id ${id}`);
  return layer;
}

export function waterLayer(map: MapDocument, id: string) {
  const layer = map.layers.find((l) => l.id === id);
  if (layer?.kind !== "water") throw new Error(`No water layer with id ${id}`);
  return layer;
}

export function structureLayer(map: MapDocument, id: string) {
  const layer = map.layers.find((l) => l.id === id);
  if (layer?.kind !== "structure") throw new Error(`No structure layer with id ${id}`);
  return layer;
}

export function labelLayer(map: MapDocument, id: string) {
  const layer = map.layers.find((l) => l.id === id);
  if (layer?.kind !== "labels") throw new Error(`No label layer with id ${id}`);
  return layer;
}

function layerAssets(layer: Layer): string[] {
  switch (layer.kind) {
    case "stamps":
      return layer.stamps.map((stamp) => stamp.asset);
    case "floor":
      return layer.areas.map((area) => area.pattern);
    case "paint":
      return layer.marks.flatMap((mark) => (mark.pattern ? [mark.pattern.asset] : []));
    case "paths":
      return layer.paths.map((path) => path.asset);
    case "structure":
      return layer.structures
        .flatMap((s) => [s.wall, s.door, s.window, ...s.rooms.map((room) => room.floor)])
        .flatMap((look) => (look ? [look.asset] : []));
    case "water":
    case "lighting":
    case "labels":
      return [];
  }
}

export function usedAssets(map: MapDocument) {
  return [...new Set(map.layers.flatMap(layerAssets))];
}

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
  // And maps from before variants show their base map.
  map.variants ??= [createVariant("Base")];
  map.shownVariant ??= map.variants[0].id;
  return map;
}
