import { Container, Text } from "pixi.js";
import { ItemViews } from "$lib/canvas/itemViews";
import type { Size } from "$lib/grid/snap";
import type { Label, LabelLayer } from "$lib/map/document";
import { labelFonts } from "./fonts";
import { alignAnchor } from "./label";

// One label's text. Edits change a label in place, so the view keeps a copy of what it drew to tell when to draw again,
// since redrawing renders the text anew.
export class LabelView {
  // A label is drawn once at its full size and then shown far smaller when zoomed out, which breaks up without mipmaps.
  readonly text = new Text({ autoGenerateMipmaps: true });
  private drawn: Label | null = null;

  draw(label: Label) {
    const drawn = this.drawn;
    if (drawn && (Object.keys(label) as (keyof Label)[]).every((key) => label[key] === drawn[key])) return;
    this.drawn = { ...label };
    this.text.text = label.text;
    this.text.style = {
      fontFamily: labelFonts[label.font].family,
      fontSize: label.size,
      fill: label.color,
      stroke: { color: label.outline.color, width: label.outline.width, join: "round" },
      align: label.align,
    };
    this.text.anchor.set(alignAnchor[label.align], 0.5);
    this.text.position.set(label.x, label.y);
    this.text.rotation = label.rotation;
  }

  size(): Size {
    return { width: this.text.width, height: this.text.height };
  }

  destroy() {
    this.text.destroy();
  }
}

export class LabelTexts {
  private views = new ItemViews<LabelView>();

  sync(container: Container, layer: LabelLayer) {
    layer.labels.forEach((label, index) => {
      const view = this.views.take(label.id, () => new LabelView());
      if (view.text.parent !== container) container.addChild(view.text);
      view.text.zIndex = index;
      view.draw(label);
    });
  }

  // The size of a label's text as drawn, which only the renderer can measure. Null for a label not drawn yet.
  size(id: string) {
    return this.views.get(id)?.size() ?? null;
  }

  dropUntaken() {
    this.views.dropUntaken();
  }
}
