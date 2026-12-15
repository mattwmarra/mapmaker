import { Container, Graphics } from "pixi.js";
import { fillShape } from "$lib/canvas/patternFill";
import { ItemViews } from "$lib/canvas/itemViews";
import type { TextureLoads } from "$lib/canvas/textureLoads";
import type { FloorArea, FloorLayer } from "$lib/map/document";

// Remembers the area it was drawn from: edits replace areas rather than change them, so a new object means a redraw.
class FloorFill {
  readonly graphics = new Graphics();
  area: FloorArea | null = null;

  destroy() {
    this.graphics.destroy();
  }
}

export class FloorFills {
  private fills = new ItemViews<FloorFill>();

  constructor(private loads: TextureLoads) {}

  sync(container: Container, layer: FloorLayer) {
    layer.areas.forEach((area, index) => {
      const fill = this.fills.take(area.id, () => new FloorFill());
      if (fill.area !== area) {
        fill.area = area;
        this.draw(fill, area);
      }
      if (fill.graphics.parent !== container) container.addChild(fill.graphics);
      fill.graphics.zIndex = index;
    });
  }

  dropUntaken() {
    this.fills.dropUntaken();
  }

  private draw(fill: FloorFill, area: FloorArea) {
    this.loads.track(
      this.loads.image(area.pattern).then((texture) => {
        // A later edit may have replaced the area while its pattern was loading.
        if (fill.graphics.destroyed || fill.area !== area) return;
        fill.graphics.clear();
        fillShape(fill.graphics, area.shape, texture, area.scale);
      }),
    );
  }
}
