import { AlphaFilter, BlurFilter, Container, Sprite } from "pixi.js";
import type { ItemViews } from "$lib/canvas/itemViews";
import type { StampLayer } from "$lib/map/document";
import { shadowOffset } from "./dropShadow";

// A stamp layer's drop shadow: its stamps again in black, under the stamps themselves. Blurring and fading the copies
// as one flattened group keeps overlapping shadows from darkening each other, and costs the same two filters however
// many stamps there are.
export class DropShadowView {
  readonly container = new Container({ zIndex: -1 });
  private blur = new BlurFilter();
  private fade = new AlphaFilter();
  private softness = 0;
  // Each copy with the stamp's own sprite, whose image may still be loading.
  private copies = new Map<string, { copy: Sprite; sprite: Sprite }>();

  constructor(parent: Container) {
    parent.addChild(this.container);
    this.container.filters = [this.blur, this.fade];
    this.container.onRender = () => this.beforeRender();
  }

  sync(layer: StampLayer, sprites: ItemViews<Sprite>) {
    this.container.visible = layer.dropShadow.on;
    const offset = shadowOffset(layer.dropShadow);
    this.container.position.set(offset.x, offset.y);
    this.fade.alpha = layer.dropShadow.opacity;
    this.softness = layer.dropShadow.softness;
    // A layer with its shadow off keeps no copies, so it costs nothing.
    const casting = layer.dropShadow.on ? layer.stamps.filter((s) => s.dropShadow) : [];
    const live = new Set<string>();
    for (const stamp of casting) {
      const sprite = sprites.get(stamp.id);
      if (!sprite) continue;
      live.add(stamp.id);
      let copy = this.copies.get(stamp.id)?.copy;
      if (!copy) {
        copy = this.container.addChild(new Sprite({ texture: sprite.texture, anchor: 0.5, tint: 0x000000 }));
        this.copies.set(stamp.id, { copy, sprite });
      }
      copy.position.copyFrom(sprite.position);
      copy.rotation = sprite.rotation;
      copy.scale.copyFrom(sprite.scale);
      copy.alpha = sprite.alpha;
    }
    for (const [id, { copy }] of this.copies) {
      if (live.has(id)) continue;
      copy.destroy();
      this.copies.delete(id);
    }
  }

  destroy() {
    this.container.destroy({ children: true });
    this.blur.destroy();
    this.fade.destroy();
  }

  // Pixi blurs in screen pixels, so the blur is scaled to the zoom, or to an export's scale, to stay as soft on the map
  // at any size. A copy also picks up its stamp's image here once it has loaded.
  private beforeRender() {
    let scale = 1;
    for (let c: Container | null = this.container; c; c = c.parent) scale *= c.scale.x;
    this.blur.strength = this.softness * scale;
    for (const { copy, sprite } of this.copies.values()) copy.texture = sprite.texture;
  }
}
