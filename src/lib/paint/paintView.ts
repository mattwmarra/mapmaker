import { Container, Graphics, Sprite, Texture } from "pixi.js";
import { fillShape } from "$lib/canvas/patternFill";
import type { Look, PaintMark } from "$lib/map/document";
import { rectangleShape } from "$lib/shapes/shapes";
import { drawSoftMask } from "./softMask";

// One mark of a paint layer: its pattern across the mark's area, showing only through the mark's soft mask.
export class PaintMarkView {
  readonly container = new Container();
  private fill = new Graphics();
  private mask = new Sprite(Texture.EMPTY);

  constructor() {
    this.container.addChild(this.fill, this.mask);
    this.container.mask = this.mask;
  }

  draw(mark: PaintMark, look: Look, erasers: PaintMark[], texture: Texture, cellSize: number) {
    const { canvas, area } = drawSoftMask(mark, erasers, cellSize);
    this.releaseMask();
    this.mask.texture = Texture.from(canvas);
    this.mask.position.set(area.x, area.y);
    this.mask.width = area.width;
    this.mask.height = area.height;
    const corner = { x: area.x + area.width, y: area.y + area.height };
    fillShape(this.fill.clear(), rectangleShape(area, corner), texture, look.scale);
    this.container.alpha = mark.opacity;
  }

  destroy() {
    this.releaseMask();
    this.container.destroy({ children: true });
  }

  private releaseMask() {
    if (this.mask.texture !== Texture.EMPTY) this.mask.texture.destroy(true);
  }
}
