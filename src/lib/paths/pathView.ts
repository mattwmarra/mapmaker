import type { Container, Texture } from "pixi.js";
import { ItemViews } from "$lib/canvas/itemViews";
import { StripMesh } from "$lib/canvas/stripMesh";
import type { TextureLoads } from "$lib/canvas/textureLoads";
import type { Path, PathLayer } from "$lib/map/document";
import { pathStrip, repeatLength } from "./path";

// One path: its art repeated along a strip that follows the path's line. The art runs along the path left to right, the
// way DungeonDraft lays out path images, with its top along the path's left edge, so a path drawn rightward shows its
// art the right way up.
export class PathView {
  readonly mesh = new StripMesh();
  drawn: Path | null = null;

  async draw(path: Path, load: (asset: string) => Promise<Texture>) {
    this.drawn = path;
    const texture = await load(path.asset);
    // A later edit may have replaced the path while its art was loading.
    if (this.drawn !== path || this.mesh.destroyed) return;
    const strip = pathStrip(path);
    this.mesh.show(texture, [{ strip, alpha: strip.alpha, repeat: repeatLength(path, strip.length, texture) }]);
  }

  destroy() {
    this.mesh.destroy();
  }
}

export class PathLines {
  private views = new ItemViews<PathView>();

  constructor(private loads: TextureLoads) {}

  sync(container: Container, layer: PathLayer) {
    layer.paths.forEach((path, index) => {
      const view = this.views.take(path.id, () => new PathView());
      if (view.drawn !== path) this.loads.track(view.draw(path, this.loads.image));
      if (view.mesh.parent !== container) container.addChild(view.mesh);
      view.mesh.zIndex = index;
    });
  }

  dropUntaken() {
    this.views.dropUntaken();
  }
}
