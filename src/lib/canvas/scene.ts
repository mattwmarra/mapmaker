import {
  AlphaFilter,
  Assets,
  Container,
  DarkenBlend,
  Graphics,
  LightenBlend,
  OverlayBlend,
  Rectangle,
  Sprite,
  Texture,
  type Renderer,
} from "pixi.js";
import "pixi.js/advanced-blend-modes";
import { assetUrl } from "$lib/assets/library";
import { LabelView } from "$lib/labels/labelView";
import { lightBrightness, type LoopMoment } from "$lib/lighting/animation";
import { lightBlockers } from "$lib/lighting/blockers";
import { assetHull, blockingStamps } from "$lib/lighting/outlines";
import { isSeen, pathSolids } from "$lib/lighting/seen";
import { stampOutline } from "$lib/lighting/silhouette";
import { LightMesh } from "$lib/lighting/lightMesh";
import { MaskView } from "$lib/masks/maskView";
import { PaintMarkView } from "$lib/paint/paintView";
import { marksOverlap } from "$lib/paint/softMask";
import { PathView } from "$lib/paths/pathView";
import { DropShadowView } from "$lib/shadows/dropShadowView";
import { StructureView } from "$lib/structures/structureView";
import { WaterView } from "$lib/water/waterView";
import type { Rect } from "$lib/edit/box";
import type {
  BlendMode,
  FloorArea,
  FloorLayer,
  LabelLayer,
  Layer,
  LightingLayer,
  Look,
  MapDocument,
  PaintLayer,
  PaintMark,
  PathLayer,
  Stamp,
  StampLayer,
  StructureLayer,
  WaterLayer,
} from "$lib/map/document";
import { fillShape } from "./patternFill";
import type { Point } from "./viewport";

// Pixi draws these through a back-buffer shader that already blends the layer's stamps as one group.
const ADVANCED_BLEND_MODES = new Set<BlendMode>(["overlay", "darken", "lighten"]);

// A lighting layer's lights carry their own add and multiply blends, which would split Pixi's grouping, so its light map
// is flattened first and blended against the map below by one of these.
const blendFilters = { overlay: new OverlayBlend(), darken: new DarkenBlend(), lighten: new LightenBlend() };

interface LayerView {
  container: Container;
  filter: AlphaFilter;
  // Lighting layers only: the light map's base color, under every light.
  ambient?: Graphics;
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

function applyStamp(sprite: Sprite, stamp: Stamp) {
  sprite.position.set(stamp.x, stamp.y);
  sprite.rotation = stamp.rotation;
  sprite.scale.set(stamp.flipX ? -stamp.scale : stamp.scale, stamp.scale);
  sprite.tint = stamp.tint;
  sprite.alpha = stamp.opacity;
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

// Keeps Pixi objects in step with the map by id, so a change touches only the sprites it affects.
export class MapScene {
  readonly root = new Container({ sortableChildren: true });
  private layers = new Map<string, LayerView>();
  private sprites = new Map<string, Sprite>();
  private lights = new Map<string, LightMesh>();
  // Remembers the area each was drawn from: edits replace areas rather than change them, so a new object means a redraw.
  private floors = new Map<string, { graphics: Graphics; area: FloorArea }>();
  private structures = new Map<string, StructureView>();
  private paths = new Map<string, PathView>();
  private labels = new Map<string, LabelView>();
  private water = new Map<string, WaterView>();
  // Like floors, plus the erasers painted over each mark, since a new or changed eraser cuts into the marks under it.
  private paintMarks = new Map<string, { view: PaintMarkView; mark: PaintMark | null; erasers: PaintMark[] }>();
  private lastMap: MapDocument | null = null;
  private loading = new Set<Promise<void>>();
  onTextureLoad = () => {};

  sync(map: MapDocument) {
    this.lastMap = map;
    const liveLayers = new Set<string>();
    const liveItems = new Set<string>();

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
        this.syncStamps(view.container, layer, liveItems);
        view.dropShadow ??= new DropShadowView(view.container);
        view.dropShadow.sync(layer, this.sprites);
      }
      else if (layer.kind === "floor") this.syncFloors(view.container, layer, liveItems);
      else if (layer.kind === "paint") {
        this.syncPaint(view.container, layer, liveItems, map.cellSize);
        clipToMap(view, layer, map);
      }
      // Water keeps the part of a body dragged off the map, so it comes back whole, and the layer is cut at the frame.
      else if (layer.kind === "water") {
        this.syncWater(view.container, layer, liveItems, map);
        clipToMap(view, layer, map);
      }
      else if (layer.kind === "paths") this.syncPaths(view.container, layer, liveItems);
      else if (layer.kind === "structure") {
        view.walls ??= { container: this.root.addChild(new Container({ sortableChildren: true })), filter: new AlphaFilter() };
        view.walls.container.zIndex = wallsDepth(map.layers, layerIndex);
        applyLayer(view.walls, layer);
        this.syncStructures(view.container, view.walls.container, layer, liveItems, map.cellSize);
      }
      else if (layer.kind === "labels") this.syncLabels(view.container, layer, liveItems);
      else this.syncLights(view, layer, liveItems);
      view.mask.sync(layer.mask, map, view.walls ? [view.container, view.walls.container] : [view.container]);
    });
    this.fitLightMaps(map);

    for (const [id, sprite] of this.sprites) {
      if (liveItems.has(id)) continue;
      sprite.destroy();
      this.sprites.delete(id);
    }
    for (const [id, light] of this.lights) {
      if (liveItems.has(id)) continue;
      light.destroy();
      this.lights.delete(id);
    }
    for (const [id, floor] of this.floors) {
      if (liveItems.has(id)) continue;
      floor.graphics.destroy();
      this.floors.delete(id);
    }
    for (const [id, paint] of this.paintMarks) {
      if (liveItems.has(id)) continue;
      paint.view.destroy();
      this.paintMarks.delete(id);
    }
    for (const [id, body] of this.water) {
      if (liveItems.has(id)) continue;
      body.destroy();
      this.water.delete(id);
    }
    for (const [id, path] of this.paths) {
      if (liveItems.has(id)) continue;
      path.destroy();
      this.paths.delete(id);
    }
    for (const [id, structure] of this.structures) {
      if (liveItems.has(id)) continue;
      structure.destroy();
      this.structures.delete(id);
    }
    for (const [id, label] of this.labels) {
      if (liveItems.has(id)) continue;
      label.destroy();
      this.labels.delete(id);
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

  private syncStamps(container: Container, layer: StampLayer, live: Set<string>) {
    layer.stamps.forEach((stamp, index) => {
      live.add(stamp.id);
      let sprite = this.sprites.get(stamp.id);
      if (!sprite) {
        sprite = this.createSprite(stamp.asset);
        this.sprites.set(stamp.id, sprite);
      }
      if (sprite.parent !== container) container.addChild(sprite);
      sprite.zIndex = index;
      applyStamp(sprite, stamp);
    });
  }

  private syncFloors(container: Container, layer: FloorLayer, live: Set<string>) {
    layer.areas.forEach((area, index) => {
      live.add(area.id);
      let floor = this.floors.get(area.id);
      if (!floor) {
        floor = { graphics: new Graphics(), area };
        this.floors.set(area.id, floor);
        this.drawFloor(floor.graphics, area);
      } else if (floor.area !== area) {
        floor.area = area;
        this.drawFloor(floor.graphics, area);
      }
      if (floor.graphics.parent !== container) container.addChild(floor.graphics);
      floor.graphics.zIndex = index;
    });
  }

  private drawFloor(graphics: Graphics, area: FloorArea) {
    this.track(
      Assets.load<Texture>(assetUrl(area.pattern)).then((texture) => {
        // A later edit may have replaced the area while its pattern was loading.
        if (graphics.destroyed || this.floors.get(area.id)?.area !== area) return;
        graphics.clear();
        fillShape(graphics, area.shape, texture, area.scale);
        this.onTextureLoad();
      }),
    );
  }

  private syncPaint(container: Container, layer: PaintLayer, live: Set<string>, cellSize: number) {
    layer.marks.forEach((mark, index) => {
      // An eraser shows nothing itself; it cuts into the masks of the marks painted before it.
      if (!mark.pattern) return;
      live.add(mark.id);
      const erasers = layer.marks.slice(index + 1).filter((e) => !e.pattern && marksOverlap(mark, e));
      let paint = this.paintMarks.get(mark.id);
      if (!paint) {
        paint = { view: new PaintMarkView(), mark: null, erasers: [] };
        this.paintMarks.set(mark.id, paint);
      }
      const sameErasers = erasers.length === paint.erasers.length && erasers.every((e, i) => e === paint.erasers[i]);
      if (paint.mark !== mark || !sameErasers) {
        paint.mark = mark;
        paint.erasers = erasers;
        this.drawPaintMark(paint, mark, mark.pattern, erasers, cellSize);
      }
      if (paint.view.container.parent !== container) container.addChild(paint.view.container);
      paint.view.container.zIndex = index;
    });
  }

  private drawPaintMark(
    paint: { view: PaintMarkView; mark: PaintMark | null; erasers: PaintMark[] },
    mark: PaintMark,
    look: Look,
    erasers: PaintMark[],
    cellSize: number,
  ) {
    this.track(
      Assets.load<Texture>(assetUrl(look.asset)).then((texture) => {
        // A later edit may have replaced the mark, or what erases it, while its pattern was loading.
        if (paint.view.container.destroyed || paint.mark !== mark || paint.erasers !== erasers) return;
        paint.view.draw(mark, look, erasers, texture, cellSize);
        this.onTextureLoad();
      }),
    );
  }

  private syncWater(container: Container, layer: WaterLayer, live: Set<string>, map: MapDocument) {
    layer.bodies.forEach((body, index) => {
      live.add(body.id);
      let view = this.water.get(body.id);
      if (!view) {
        view = new WaterView();
        this.water.set(body.id, view);
      }
      if (view.drawn !== body) view.draw(body, map);
      if (view.container.parent !== container) container.addChild(view.container);
      view.container.zIndex = index;
    });
  }

  private syncPaths(container: Container, layer: PathLayer, live: Set<string>) {
    layer.paths.forEach((path, index) => {
      live.add(path.id);
      let view = this.paths.get(path.id);
      if (!view) {
        view = new PathView();
        this.paths.set(path.id, view);
      }
      if (view.drawn !== path) {
        const load = (asset: string) => Assets.load<Texture>(assetUrl(asset));
        this.track(view.draw(path, load).then(() => this.onTextureLoad()));
      }
      if (view.mesh.parent !== container) container.addChild(view.mesh);
      view.mesh.zIndex = index;
    });
  }

  private syncStructures(container: Container, walls: Container, layer: StructureLayer, live: Set<string>, cellSize: number) {
    layer.structures.forEach((structure, index) => {
      live.add(structure.id);
      let view = this.structures.get(structure.id);
      if (!view) {
        view = new StructureView();
        this.structures.set(structure.id, view);
      }
      if (view.drawn !== structure) {
        const load = (asset: string) => Assets.load<Texture>(assetUrl(asset));
        this.track(view.draw(structure, cellSize, load).then(() => this.onTextureLoad()));
      }
      if (view.floors.parent !== container) container.addChild(view.floors);
      if (view.walls.parent !== walls) walls.addChild(view.walls);
      view.floors.zIndex = index;
      view.walls.zIndex = index;
    });
  }

  private syncLabels(container: Container, layer: LabelLayer, live: Set<string>) {
    layer.labels.forEach((label, index) => {
      live.add(label.id);
      let view = this.labels.get(label.id);
      if (!view) {
        view = new LabelView();
        this.labels.set(label.id, view);
      }
      if (view.text.parent !== container) container.addChild(view.text);
      view.text.zIndex = index;
      view.draw(label);
    });
  }

  // The size of a label's text as drawn, which only the renderer can measure. Null for a label not drawn yet.
  labelSize(id: string) {
    return this.labels.get(id)?.size() ?? null;
  }

  private syncLights(view: LayerView, layer: LightingLayer, live: Set<string>) {
    if (!view.ambient) {
      view.ambient = new Graphics({ zIndex: -1 });
      view.container.addChild(view.ambient);
    }
    layer.lights.forEach((light, index) => {
      live.add(light.id);
      let lightMesh = this.lights.get(light.id);
      if (!lightMesh) {
        lightMesh = new LightMesh();
        this.lights.set(light.id, lightMesh);
      }
      if (lightMesh.mesh.parent !== view.container) view.container.addChild(lightMesh.mesh);
      lightMesh.mesh.zIndex = index;
      lightMesh.mesh.visible = light.on;
    });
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
    const lighting = map.layers.filter((l) => l.kind === "lighting");
    if (lighting.length === 0) return;
    const area = this.lightArea(map);
    const blockers = lightBlockers(map);
    const solids = this.solidOutlines(map);
    for (const layer of lighting) {
      this.layers.get(layer.id)?.ambient?.clear().rect(area.x, area.y, area.width, area.height).fill(layer.ambient);
      for (const light of layer.lights) this.lights.get(light.id)?.update(light, area, blockers, solids);
    }
  }

  // Where each light-blocking stamp and path the builder can see stands, as outlines on the map. A stamp whose image
  // is still loading casts nothing until it arrives.
  solidOutlines(map: MapDocument) {
    const stamps = blockingStamps(map).flatMap((stamp) => {
      const sprite = this.sprites.get(stamp.id);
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
    for (const structure of this.structures.values()) structure.showSecretDoors(shown);
  }

  // A print can save ink by leaving out the floors and paint that cover most of the paper. Walls, stamps, water and
  // paths stay, so the map still reads.
  showFloors(shown: boolean) {
    for (const layer of this.lastMap?.layers ?? []) {
      const view = this.layers.get(layer.id);
      if ((layer.kind === "floor" || layer.kind === "paint") && view) view.container.visible = shown && layer.visible;
    }
    for (const structure of this.structures.values()) structure.floors.visible = shown;
  }

  // Null holds every light steady again.
  animateLights(moment: LoopMoment | null) {
    for (const layer of this.lastMap?.layers ?? []) {
      if (layer.kind !== "lighting") continue;
      for (const light of layer.lights) this.lights.get(light.id)?.setBrightness(moment ? lightBrightness(light, moment) : 1);
    }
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
    await Promise.all(this.loading);
  }

  // Searches from the top of the stack, so the stamp you can see is the one you get.
  stampAt(layer: StampLayer, point: Point) {
    for (let i = layer.stamps.length - 1; i >= 0; i--) {
      const sprite = this.sprites.get(layer.stamps[i].id);
      if (!sprite) continue;
      const local = sprite.toLocal(point, this.root);
      if (Math.abs(local.x) <= sprite.texture.width / 2 && Math.abs(local.y) <= sprite.texture.height / 2) {
        return layer.stamps[i].id;
      }
    }
    return null;
  }

  stampCorners(id: string): Point[] | null {
    const sprite = this.sprites.get(id);
    if (!sprite) return null;
    const w = sprite.texture.width / 2;
    const h = sprite.texture.height / 2;
    return [
      { x: -w, y: -h },
      { x: w, y: -h },
      { x: w, y: h },
      { x: -w, y: h },
    ].map((corner) => this.root.toLocal(corner, sprite));
  }

  private createSprite(asset: string) {
    const sprite = new Sprite({ texture: Texture.EMPTY, anchor: 0.5 });
    this.track(
      Assets.load<Texture>(assetUrl(asset)).then((texture) => {
        if (sprite.destroyed) return;
        sprite.texture = texture;
        // A stamp's size is only known once its image loads, and it may turn out to hang past the light map.
        if (this.lastMap) this.fitLightMaps(this.lastMap);
        this.onTextureLoad();
      }),
    );
    return sprite;
  }

  private track(load: Promise<void>) {
    this.loading.add(load);
    load.finally(() => this.loading.delete(load));
  }
}
