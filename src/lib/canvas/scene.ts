import {
  AlphaFilter,
  Container,
  DarkenBlend,
  Graphics,
  LightenBlend,
  OverlayBlend,
  Rectangle,
  Texture,
  type Renderer,
} from "pixi.js";
import "pixi.js/advanced-blend-modes";
import type { Rect } from "$lib/edit/box";
import { FloorFills } from "$lib/floors/floorFills";
import { LabelTexts } from "$lib/labels/labelView";
import type { LoopMoment } from "$lib/lighting/animation";
import { lightBlockers } from "$lib/lighting/blockers";
import { LightMaps } from "$lib/lighting/lightMaps";
import { assetHull, blockingStamps } from "$lib/lighting/outlines";
import { isSeen, pathSolids } from "$lib/lighting/seen";
import { stampOutline } from "$lib/lighting/silhouette";
import type { BlendMode, Layer, MapDocument, StampLayer } from "$lib/map/document";
import { MaskView } from "$lib/masks/maskView";
import { PaintMarks } from "$lib/paint/paintView";
import { PathLines } from "$lib/paths/pathView";
import { DropShadowView } from "$lib/shadows/dropShadowView";
import { StampSprites } from "$lib/stamps/stampSprites";
import { StructureViews } from "$lib/structures/structureView";
import { WaterBodies } from "$lib/water/waterView";
import { TextureLoads } from "./textureLoads";
import type { Point } from "./viewport";

// Pixi draws these through a back-buffer shader that already blends the layer's stamps as one group.
const ADVANCED_BLEND_MODES = new Set<BlendMode>(["overlay", "darken", "lighten"]);

// A lighting layer's lights carry their own add and multiply blends, which would split Pixi's grouping, so its light map
// is flattened first and blended against the map below by one of these.
const blendFilters = { overlay: new OverlayBlend(), darken: new DarkenBlend(), lighten: new LightenBlend() };

interface LayerView {
  container: Container;
  filter: AlphaFilter;
  // Paint layers only: the map's outline, which the layer shows through.
  frame?: Graphics;
  // Stamp layers only: the shadow on the ground under their stamps.
  dropShadow?: DropShadowView;
  // Structure layers only: their walls, doors and windows, which stand over the ground laid on their floors.
  walls?: { container: Container; filter: AlphaFilter };
  mask: MaskView;
}

// Marks keep their whole shape, since blurring a shape cut at the map's edge would fade it along the frame. The layer is
// cut at the frame instead, crisply. A layer mask ends at the frame too, so it takes the frame's place.
function clipToMap(view: LayerView, layer: Layer, map: MapDocument) {
  if (layer.mask?.on) {
    view.frame?.removeFromParent();
    return;
  }
  view.frame ??= new Graphics();
  if (view.frame.parent !== view.container) view.container.addChild(view.frame);
  view.frame.clear().rect(0, 0, map.width, map.height).fill(0xffffff);
  view.container.mask = view.frame;
}

// Paint, water and paths laid over a room's floor go under its walls, so a structure layer's walls stand over the ground
// layers above it, up to the next layer of anything else.
const GROUND_KINDS = new Set<Layer["kind"]>(["floor", "paint", "water", "paths"]);

function wallsDepth(layers: Layer[], index: number) {
  const above = layers.findIndex((l, i) => i > index && !GROUND_KINDS.has(l.kind));
  return (above === -1 ? layers.length : above) - 0.5;
}

// Flattening the layer through a filter first makes opacity and blending apply to the layer as a whole,
// so overlapping stamps on a faded or multiplied layer do not show through or darken each other.
function applyLayer({ container, filter }: Pick<LayerView, "container" | "filter">, layer: Layer) {
  container.visible = layer.visible;
  if (layer.kind === "lighting" && ADVANCED_BLEND_MODES.has(layer.blendMode)) {
    filter.alpha = layer.opacity;
    filter.blendMode = "normal";
    container.filters = [filter, blendFilters[layer.blendMode as keyof typeof blendFilters]];
    container.blendMode = "normal";
    container.alpha = 1;
  } else if (ADVANCED_BLEND_MODES.has(layer.blendMode)) {
    container.filters = [];
    container.blendMode = layer.blendMode;
    container.alpha = layer.opacity;
  } else if (layer.blendMode === "normal" && layer.opacity === 1) {
    container.filters = [];
    container.blendMode = "normal";
    container.alpha = 1;
  } else {
    filter.alpha = layer.opacity;
    filter.blendMode = layer.blendMode;
    container.filters = [filter];
    container.blendMode = "normal";
    container.alpha = 1;
  }
}

// Keeps Pixi objects in step with the map. Each kind of layer draws its own items, kept by id, so a change touches only
// what it affects; the scene stacks, blends and masks the layers they go in.
export class MapScene {
  readonly root = new Container({ sortableChildren: true });
  readonly loads = new TextureLoads();
  private layers = new Map<string, LayerView>();
  private stamps = new StampSprites(this.loads, () => {
    if (this.lastMap) this.fitLightMaps(this.lastMap);
  });
  private floors = new FloorFills(this.loads);
  private paint = new PaintMarks(this.loads);
  private water = new WaterBodies(this.loads);
  private paths = new PathLines(this.loads);
  private structures = new StructureViews(this.loads);
  private labels = new LabelTexts();
  private lights = new LightMaps();
  private lastMap: MapDocument | null = null;

  sync(map: MapDocument) {
    this.lastMap = map;
    const liveLayers = new Set<string>();

    map.layers.forEach((layer, layerIndex) => {
      liveLayers.add(layer.id);
      let view = this.layers.get(layer.id);
      if (!view) {
        view = { container: new Container({ sortableChildren: true }), filter: new AlphaFilter(), mask: new MaskView() };
        this.layers.set(layer.id, view);
        this.root.addChild(view.container);
      }
      view.container.zIndex = layerIndex;
      applyLayer(view, layer);
      if (layer.kind === "stamps") {
        this.stamps.sync(view.container, layer);
        view.dropShadow ??= new DropShadowView(view.container);
        view.dropShadow.sync(layer, this.stamps.sprites);
      }
      else if (layer.kind === "floor") this.floors.sync(view.container, layer);
      else if (layer.kind === "paint") {
        this.paint.sync(view.container, layer, map.cellSize);
        clipToMap(view, layer, map);
      }
      // Water keeps the part of a body dragged off the map, so it comes back whole, and the layer is cut at the frame.
      else if (layer.kind === "water") {
        this.water.sync(view.container, layer, map);
        clipToMap(view, layer, map);
      }
      else if (layer.kind === "paths") this.paths.sync(view.container, layer);
      else if (layer.kind === "structure") {
        view.walls ??= { container: this.root.addChild(new Container({ sortableChildren: true })), filter: new AlphaFilter() };
        view.walls.container.zIndex = wallsDepth(map.layers, layerIndex);
        applyLayer(view.walls, layer);
        this.structures.sync(view.container, view.walls.container, layer, map.cellSize);
      }
      else if (layer.kind === "labels") this.labels.sync(view.container, layer);
      else this.lights.sync(view.container, layer);
      view.mask.sync(layer.mask, map, view.walls ? [view.container, view.walls.container] : [view.container]);
    });
    this.fitLightMaps(map);

    for (const kind of [this.stamps, this.floors, this.paint, this.water, this.paths, this.structures, this.labels, this.lights]) {
      kind.dropUntaken();
    }
    for (const [id, view] of this.layers) {
      if (liveLayers.has(id)) continue;
      view.dropShadow?.destroy();
      view.mask.destroy();
      view.walls?.container.destroy();
      view.walls?.filter.destroy();
      view.container.destroy();
      view.filter.destroy();
      this.layers.delete(id);
    }
  }

  // The size of a label's text as drawn, which only the renderer can measure. Null for a label not drawn yet.
  labelSize(id: string) {
    return this.labels.size(id);
  }

  // Covers the map and any stamps hanging past its edge, and no more, so the empty canvas around the map stays unlit.
  private lightArea(map: MapDocument): Rect {
    let [minX, minY, maxX, maxY] = [0, 0, map.width, map.height];
    for (const layer of map.layers) {
      const view = this.layers.get(layer.id);
      if (layer.kind !== "stamps" || !view) continue;
      const bounds = view.container.getLocalBounds();
      minX = Math.min(minX, bounds.minX);
      minY = Math.min(minY, bounds.minY);
      maxX = Math.max(maxX, bounds.maxX);
      maxY = Math.max(maxY, bounds.maxY);
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }

  private fitLightMaps(map: MapDocument) {
    if (!map.layers.some((l) => l.kind === "lighting")) return;
    this.lights.fit(map, this.lightArea(map), lightBlockers(map), this.solidOutlines(map));
  }

  // Where each light-blocking stamp and path the builder can see stands, as outlines on the map. A stamp whose image
  // is still loading casts nothing until it arrives.
  solidOutlines(map: MapDocument) {
    const stamps = blockingStamps(map).flatMap((stamp) => {
      const sprite = this.stamps.sprites.get(stamp.id);
      if (!sprite || sprite.texture === Texture.EMPTY) return [];
      const outline = stampOutline(assetHull(stamp.asset, sprite.texture), stamp);
      return isSeen(map, stamp, outline) ? [outline] : [];
    });
    return [...stamps, ...pathSolids(map)];
  }

  // An export can leave the lighting out of the image, for a virtual tabletop that lights the map itself.
  showLighting(shown: boolean) {
    for (const layer of this.lastMap?.layers ?? []) {
      const view = this.layers.get(layer.id);
      if (layer.kind === "lighting" && view) view.container.visible = shown && layer.visible;
    }
  }

  // And can leave out what only the game master should see: GM-only layers of notes, and secret doors, which the
  // players see as plain wall.
  showGmOnly(shown: boolean) {
    for (const layer of this.lastMap?.layers ?? []) {
      const view = this.layers.get(layer.id);
      if (layer.kind === "labels" && layer.gmOnly && view) view.container.visible = shown && layer.visible;
    }
    this.structures.showSecretDoors(shown);
  }

  // A print can save ink by leaving out the floors and paint that cover most of the paper. Walls, stamps, water and
  // paths stay, so the map still reads.
  showFloors(shown: boolean) {
    for (const layer of this.lastMap?.layers ?? []) {
      const view = this.layers.get(layer.id);
      if ((layer.kind === "floor" || layer.kind === "paint") && view) view.container.visible = shown && layer.visible;
    }
    this.structures.showFloors(shown);
  }

  // Null holds every light steady again.
  animateLights(moment: LoopMoment | null) {
    if (this.lastMap) this.lights.animate(this.lastMap, moment);
  }

  // Thumbnails show a layer's contents plainly, like Photoshop's, whatever its visibility, opacity or blend mode.
  thumbnail(renderer: Renderer, layer: Layer, map: MapDocument, resolution: number) {
    const view = this.layers.get(layer.id);
    if (!view) throw new Error(`No layer view for ${layer.id}`);
    const { container, walls } = view;
    for (const part of walls ? [container, walls.container] : [container]) {
      part.visible = true;
      part.filters = [];
      part.blendMode = "normal";
      part.alpha = 1;
    }
    // A structure's walls stand apart from its floors on the map, so they join them, on top, for the picture.
    const depth = walls?.container.zIndex ?? 0;
    if (walls) {
      container.addChild(walls.container);
      walls.container.zIndex = Infinity;
    }
    const texture = renderer.generateTexture({
      target: container,
      frame: new Rectangle(0, 0, map.width, map.height),
      resolution,
    });
    if (walls) {
      this.root.addChild(walls.container);
      walls.container.zIndex = depth;
      applyLayer(walls, layer);
    }
    applyLayer(view, layer);
    return texture;
  }

  // An export taken earlier would leave out stamps whose images are still on their way.
  async texturesLoaded() {
    await this.loads.settled();
  }

  stampAt(layer: StampLayer, point: Point) {
    return this.stamps.stampAt(layer, point, this.root);
  }

  stampCorners(id: string): Point[] | null {
    return this.stamps.corners(id, this.root);
  }
}
