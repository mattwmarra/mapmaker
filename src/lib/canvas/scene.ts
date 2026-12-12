import { AlphaFilter, Assets, Container, Rectangle, Sprite, Texture, type Renderer } from "pixi.js";
import "pixi.js/advanced-blend-modes";
import { assetUrl } from "$lib/assets/library";
import type { BlendMode, Layer, MapDocument, Stamp } from "$lib/map/document";
import type { Point } from "./viewport";

// Pixi draws these through a back-buffer shader that already blends the layer's stamps as one group.
const ADVANCED_BLEND_MODES = new Set<BlendMode>(["overlay", "darken", "lighten"]);

interface LayerView {
  container: Container;
  filter: AlphaFilter;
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
function applyLayer({ container, filter }: LayerView, layer: Layer) {
  container.visible = layer.visible;
  if (ADVANCED_BLEND_MODES.has(layer.blendMode)) {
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
  onTextureLoad = () => {};

  sync(map: MapDocument) {
    const liveLayers = new Set<string>();
    const liveStamps = new Set<string>();

    map.layers.forEach((layer, layerIndex) => {
      liveLayers.add(layer.id);
      let view = this.layers.get(layer.id);
      if (!view) {
        view = { container: new Container({ sortableChildren: true }), filter: new AlphaFilter() };
        this.layers.set(layer.id, view);
        this.root.addChild(view.container);
      }
      const { container } = view;
      container.zIndex = layerIndex;
      applyLayer(view, layer);

      layer.stamps.forEach((stamp, stampIndex) => {
        liveStamps.add(stamp.id);
        let sprite = this.sprites.get(stamp.id);
        if (!sprite) {
          sprite = this.createSprite(stamp.asset);
          this.sprites.set(stamp.id, sprite);
        }
        if (sprite.parent !== container) container.addChild(sprite);
        sprite.zIndex = stampIndex;
        applyStamp(sprite, stamp);
      });
    });

    for (const [id, sprite] of this.sprites) {
      if (liveStamps.has(id)) continue;
      sprite.destroy();
      this.sprites.delete(id);
    }
    for (const [id, view] of this.layers) {
      if (liveLayers.has(id)) continue;
      view.container.destroy();
      view.filter.destroy();
      this.layers.delete(id);
    }
  }

  // Thumbnails show a layer's contents plainly, like Photoshop's, whatever its visibility, opacity or blend mode.
  thumbnail(renderer: Renderer, layer: Layer, map: MapDocument, resolution: number) {
    const view = this.layers.get(layer.id);
    if (!view) throw new Error(`No layer view for ${layer.id}`);
    const { container } = view;
    container.visible = true;
    container.filters = [];
    container.blendMode = "normal";
    container.alpha = 1;
    const texture = renderer.generateTexture({
      target: container,
      frame: new Rectangle(0, 0, map.width, map.height),
      resolution,
    });
    applyLayer(view, layer);
    return texture;
  }

  // Searches from the top of the stack, so the stamp you can see is the one you get.
  stampAt(layer: Layer, point: Point) {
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
    Assets.load<Texture>(assetUrl(asset)).then((texture) => {
      if (sprite.destroyed) return;
      sprite.texture = texture;
      this.onTextureLoad();
    });
    return sprite;
  }
}
