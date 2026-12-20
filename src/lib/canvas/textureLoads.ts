import { Assets, type Texture } from "pixi.js";
import { assetUrl } from "$lib/assets/library";

// The images the scene is still waiting on. The canvas redraws as each lands, and an export waits for them all, since
// one taken earlier would leave out what is still on its way.
export class TextureLoads {
  onLoad = () => {};
  private pending = new Set<Promise<void>>();

  image = (asset: string) => Assets.load<Texture>(assetUrl(asset));

  track(work: Promise<void>) {
    const done = work.then(() => this.onLoad());
    this.pending.add(done);
    done.finally(() => this.pending.delete(done));
  }

  async settled() {
    await Promise.all(this.pending);
  }
}
