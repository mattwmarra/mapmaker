import { Container, Graphics, Sprite, Texture } from "pixi.js";
import { ItemViews } from "$lib/canvas/itemViews";
import { fillShape } from "$lib/canvas/patternFill";
import type { TextureLoads } from "$lib/canvas/textureLoads";
import type { Look, PaintLayer, PaintMark } from "$lib/map/document";
import { rectangleShape } from "$lib/shapes/shapes";
import { drawSoftMask, marksOverlap } from "./softMask";

// One mark of a paint layer: its pattern across the mark's area, showing only through the mark's soft mask. It
// remembers the mark and the erasers it was drawn with, since a new or changed eraser cuts into the marks under it.
export class PaintMarkView {
  readonly container = new Container();
  mark: PaintMark | null = null;
  erasers: PaintMark[] = [];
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

export class PaintMarks {
  private views = new ItemViews<PaintMarkView>();

  constructor(private loads: TextureLoads) {}

  sync(container: Container, layer: PaintLayer, cellSize: number) {
    layer.marks.forEach((mark, index) => {
      // An eraser shows nothing itself; it cuts into the masks of the marks painted before it.
      if (!mark.pattern) return;
      const erasers = layer.marks.slice(index + 1).filter((e) => !e.pattern && marksOverlap(mark, e));
      const view = this.views.take(mark.id, () => new PaintMarkView());
      const sameErasers = erasers.length === view.erasers.length && erasers.every((e, i) => e === view.erasers[i]);
      if (view.mark !== mark || !sameErasers) {
        view.mark = mark;
        view.erasers = erasers;
        this.draw(view, mark, mark.pattern, erasers, cellSize);
      }
      if (view.container.parent !== container) container.addChild(view.container);
      view.container.zIndex = index;
    });
  }

  dropUntaken() {
    this.views.dropUntaken();
  }

  private draw(view: PaintMarkView, mark: PaintMark, look: Look, erasers: PaintMark[], cellSize: number) {
    this.loads.track(
      this.loads.image(look.asset).then((texture) => {
        // A later edit may have replaced the mark, or what erases it, while its pattern was loading.
        if (view.container.destroyed || view.mark !== mark || view.erasers !== erasers) return;
        view.draw(mark, look, erasers, texture, cellSize);
      }),
    );
  }
}
