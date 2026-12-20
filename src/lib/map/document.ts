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
  // The group it stacks in, if any.
  group: string | null;
}

// Layers that stack, hide, lock, blend and move as one, like a Photoshop group. A group's layers always sit together in
// the map's layers, and a group goes away with its last layer. At normal blending and full opacity its layers blend
// with the map below one by one; otherwise they are flattened first and blended as one image.
export interface LayerGroup {
  id: string;
  name: string;
  blendMode: BlendMode;
  opacity: number;
  visible: boolean;
  locked: boolean;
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
  // Tiled over the water in place of its colors, so it can match the rest of the map's art.
  pattern: Look | null;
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
// so one only holds what shows, by id: whether each layer and layer group is visible, each light on and each door
// open, and each lighting layer's ambient color and darkness, which is the layer's opacity.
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
  groups: LayerGroup[];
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
  return { on: false, angle: 45, distance: Math.round(cellSize / 10), softness: Math.round(cellSize / 14), opacity: 0.65 };
}

// What every kind of layer starts with: shown whole, at full strength, blending normally.
function layerBase(name: string): LayerBase {
  return { id: newId(), name, blendMode: "normal", opacity: 1, visible: true, locked: false, mask: null, group: null };
}

export function createLayerGroup(name: string): LayerGroup {
  return { id: newId(), name, blendMode: "normal", opacity: 1, visible: true, locked: false };
}

export function createStampLayer(name: string, cellSize: number): StampLayer {
  return { ...layerBase(name), kind: "stamps", stamps: [], dropShadow: defaultDropShadow(cellSize) };
}

export function createLightingLayer(name: string): LightingLayer {
  return {
    ...layerBase(name),
    kind: "lighting",
    // Overlay on mid grey leaves the map exactly as drawn, so lights only brighten and shadows only darken, with no tint.
    blendMode: "overlay",
    ambient: "#808080",
    lights: [],
  };
}

export function createFloorLayer(name: string): FloorLayer {
  return { ...layerBase(name), kind: "floor", areas: [] };
}

export function createPaintLayer(name: string): PaintLayer {
  return { ...layerBase(name), kind: "paint", marks: [], terrain: null };
}

export function createPathLayer(name: string): PathLayer {
  return { ...layerBase(name), kind: "paths", paths: [], terrain: null };
}

export function createWaterLayer(name: string): WaterLayer {
  return { ...layerBase(name), kind: "water", bodies: [] };
}

export function createStructureLayer(name: string): StructureLayer {
  return { ...layerBase(name), kind: "structure", structures: [] };
}

export function createLabelLayer(name: string): LabelLayer {
  return { ...layerBase(name), kind: "labels", gmOnly: false, labels: [] };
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
    groups: [],
    walls: [],
    doors: [],
    trace: null,
    traits: {},
    variants: [base],
    shownVariant: base.id,
  };
}

// Throws, since tools and commands only ever ask for a layer by an id they were handed for that kind.
function layerOf<K extends Layer["kind"]>(map: MapDocument, id: string, kind: K) {
  const layer = map.layers.find((l) => l.id === id);
  if (layer?.kind !== kind) throw new Error(`No ${kind} layer with id ${id}`);
  return layer as Extract<Layer, { kind: K }>;
}

export const stampLayer = (map: MapDocument, id: string) => layerOf(map, id, "stamps");
export const lightingLayer = (map: MapDocument, id: string) => layerOf(map, id, "lighting");
export const floorLayer = (map: MapDocument, id: string) => layerOf(map, id, "floor");
export const paintLayer = (map: MapDocument, id: string) => layerOf(map, id, "paint");
export const pathLayer = (map: MapDocument, id: string) => layerOf(map, id, "paths");
export const waterLayer = (map: MapDocument, id: string) => layerOf(map, id, "water");
export const structureLayer = (map: MapDocument, id: string) => layerOf(map, id, "structure");
export const labelLayer = (map: MapDocument, id: string) => layerOf(map, id, "labels");

export const groupOf = (map: MapDocument, layer: Layer) => map.groups.find((g) => g.id === layer.group) ?? null;

// A hidden or locked group hides or locks every layer in it, whatever the layer's own setting.
export const layerShown = (map: MapDocument, layer: Layer) => layer.visible && (groupOf(map, layer)?.visible ?? true);
export const layerLocked = (map: MapDocument, layer: Layer) => layer.locked || (groupOf(map, layer)?.locked ?? false);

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
