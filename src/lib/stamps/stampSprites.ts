import { Container, Sprite, Texture } from "pixi.js";
import { ItemViews } from "$lib/canvas/itemViews";
import type { TextureLoads } from "$lib/canvas/textureLoads";
import type { Point } from "$lib/canvas/viewport";
import type { Stamp, StampLayer } from "$lib/map/document";

function applyStamp(sprite: Sprite, stamp: Stamp) {
  sprite.position.set(stamp.x, stamp.y);
  sprite.rotation = stamp.rotation;
  sprite.scale.set(stamp.flipX ? -stamp.scale : stamp.scale, stamp.scale);
  sprite.tint = stamp.tint;
  sprite.alpha = stamp.opacity;
}

// Every stamp layer's sprites. A stamp's size is only known once its image loads, so onSized runs then, since it may
// hang past what the light map covers.
export class StampSprites {
  readonly sprites = new ItemViews<Sprite>();

  constructor(
    private loads: TextureLoads,
    private onSized: () => void,
  ) {}

  sync(container: Container, layer: StampLayer) {
    layer.stamps.forEach((stamp, index) => {
      const sprite = this.sprites.take(stamp.id, () => this.createSprite(stamp.asset));
      if (sprite.parent !== container) container.addChild(sprite);
      sprite.zIndex = index;
      applyStamp(sprite, stamp);
    });
  }

  dropUntaken() {
    this.sprites.dropUntaken();
  }

  // Searches from the top of the stack, so the stamp you can see is the one you get. Root is what the point is in.
  stampAt(layer: StampLayer, point: Point, root: Container) {
    for (let i = layer.stamps.length - 1; i >= 0; i--) {
      const sprite = this.sprites.get(layer.stamps[i].id);
      if (!sprite) continue;
      const local = sprite.toLocal(point, root);
      if (Math.abs(local.x) <= sprite.texture.width / 2 && Math.abs(local.y) <= sprite.texture.height / 2) {
        return layer.stamps[i].id;
      }
    }
    return null;
  }

  corners(id: string, root: Container): Point[] | null {
    const sprite = this.sprites.get(id);
    if (!sprite) return null;
    const w = sprite.texture.width / 2;
    const h = sprite.texture.height / 2;
    return [
      { x: -w, y: -h },
      { x: w, y: -h },
      { x: w, y: h },
      { x: -w, y: h },
    ].map((corner) => root.toLocal(corner, sprite));
  }

  private createSprite(asset: string) {
    const sprite = new Sprite({ texture: Texture.EMPTY, anchor: 0.5 });
    this.loads.track(
      this.loads.image(asset).then((texture) => {
        if (sprite.destroyed) return;
        sprite.texture = texture;
        this.onSized();
      }),
    );
    return sprite;
  }
}
