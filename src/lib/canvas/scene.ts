import { Assets, Container, Sprite, Texture } from "pixi.js";
import { assetUrl } from "$lib/assets/library";
import type { Layer, MapDocument, Stamp } from "$lib/map/document";
import type { Point } from "./viewport";

function applyStamp(sprite: Sprite, stamp: Stamp) {
  sprite.position.set(stamp.x, stamp.y);
  sprite.rotation = stamp.rotation;
  sprite.scale.set(stamp.flipX ? -stamp.scale : stamp.scale, stamp.scale);
  sprite.tint = stamp.tint;
  sprite.alpha = stamp.opacity;
}

// Keeps Pixi objects in step with the map by id, so a change touches only the sprites it affects.
export class MapScene {
  readonly root = new Container({ sortableChildren: true });
  private layers = new Map<string, Container>();
  private sprites = new Map<string, Sprite>();

  sync(map: MapDocument) {
    const liveLayers = new Set<string>();
    const liveStamps = new Set<string>();

    map.layers.forEach((layer, layerIndex) => {
      liveLayers.add(layer.id);
      let container = this.layers.get(layer.id);
      if (!container) {
        container = new Container({ sortableChildren: true });
        this.layers.set(layer.id, container);
        this.root.addChild(container);
      }
      container.zIndex = layerIndex;
      container.visible = layer.visible;
      container.alpha = layer.opacity;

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
    for (const [id, container] of this.layers) {
      if (liveLayers.has(id)) continue;
      container.destroy();
      this.layers.delete(id);
    }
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

  // Moves sprites without touching the map, for live feedback while a drag is still undecided.
  offsetStamps(layer: Layer, ids: ReadonlySet<string>, offset: Point) {
    for (const stamp of layer.stamps) {
      if (ids.has(stamp.id)) this.sprites.get(stamp.id)?.position.set(stamp.x + offset.x, stamp.y + offset.y);
    }
  }

  private createSprite(asset: string) {
    const sprite = new Sprite({ texture: Texture.EMPTY, anchor: 0.5 });
    Assets.load<Texture>(assetUrl(asset)).then((texture) => {
      if (!sprite.destroyed) sprite.texture = texture;
    });
    return sprite;
  }
}
