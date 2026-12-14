import { Text } from "pixi.js";
import type { Size } from "$lib/grid/snap";
import type { Label } from "$lib/map/document";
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
