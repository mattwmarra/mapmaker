import { message } from "@tauri-apps/plugin-dialog";
import { Assets, type Texture } from "pixi.js";
import type { Look } from "$lib/map/document";
import { assetUrl, importAsset } from "./library";
import type { PickedAsset } from "./pick";

// One picked image laid out across the map rather than placed as a stamp, such as a floor pattern or wall art. It goes
// into the map's own store, like a stamp's image, and the map refers to it by its key there.
export class ArtPick {
  // Raw, so a finished import can tell whether the asset is still the one picked.
  asset = $state.raw<PickedAsset | null>(null);
  private key = $state<string | null>(null);
  // In the image's own pixels, so a door can be sized to its art before any is drawn.
  private width = 0;

  get name() {
    return this.asset?.path.split(/[\\/]/).at(-1)?.replace(/\.[^.]+$/, "") ?? null;
  }

  async pick(asset: PickedAsset) {
    this.asset = asset;
    this.key = null;
    try {
      const key = await importAsset(asset.path);
      const texture = await Assets.load<Texture>(assetUrl(key));
      if (this.asset !== asset) return;
      this.width = texture.width;
      this.key = key;
    } catch (error) {
      await message(String(error), { title: "Could not load asset", kind: "error" });
    }
  }

  // Sized like stamps: one image square per map square, times the browser's scale.
  look(cellSize: number, scale: number): Look | null {
    if (!this.asset || !this.key) return null;
    return { asset: this.key, scale: (cellSize / this.asset.pixelsPerCell) * scale };
  }

  // How long the art runs across the map, in map pixels.
  span(cellSize: number, scale: number) {
    const look = this.look(cellSize, scale);
    return look ? this.width * look.scale : null;
  }
}
