import { Container, Sprite, Texture } from "pixi.js";
import type { LayerMask, MapDocument } from "$lib/map/document";
import { drawMask } from "./mask";

// A layer's mask over its containers: a structure layer's walls stand in a container of their own, so they get a
// sprite of their own over the same texture. Redrawn only when the mask or the map's size changes, since commands
// replace a mask rather than change it.
export class MaskView {
  private sprites: Sprite[] = [];
  private texture: Texture | null = null;
  private drawn: { mask: LayerMask; width: number; height: number } | null = null;

  sync(mask: LayerMask | null, map: MapDocument, containers: Container[]) {
    if (!mask?.on) {
      // A sprite that is no longer a mask would draw as a white sheet.
      for (const sprite of this.sprites) {
        if (sprite.parent?.mask === sprite) sprite.parent.mask = null;
        sprite.removeFromParent();
      }
      return;
    }
    if (this.drawn?.mask !== mask || this.drawn.width !== map.width || this.drawn.height !== map.height) {
      this.texture?.destroy(true);
      this.texture = Texture.from(drawMask(mask, map));
      this.drawn = { mask, width: map.width, height: map.height };
    }
    containers.forEach((container, i) => {
      const sprite = (this.sprites[i] ??= new Sprite());
      sprite.texture = this.texture!;
      sprite.width = map.width;
      sprite.height = map.height;
      if (sprite.parent !== container) container.addChild(sprite);
      container.mask = sprite;
    });
  }

  destroy() {
    for (const sprite of this.sprites) sprite.destroy();
    this.texture?.destroy(true);
  }
}
