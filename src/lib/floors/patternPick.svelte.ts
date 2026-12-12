import { message } from "@tauri-apps/plugin-dialog";
import { importAsset } from "$lib/assets/library";
import type { PickedAsset } from "$lib/assets/pick";
import type { Pattern } from "./paint";

// The pattern floors are painted with. It goes into the map's own store, like a stamp's image, and floors refer to it
// by its key there.
export class PatternPick {
  // Raw, so a finished import can tell whether the pattern is still the one picked.
  asset = $state.raw<PickedAsset | null>(null);
  private key = $state<string | null>(null);

  get name() {
    return this.asset?.path.split(/[\\/]/).at(-1)?.replace(/\.[^.]+$/, "") ?? null;
  }

  async pick(asset: PickedAsset) {
    this.asset = asset;
    this.key = null;
    try {
      const key = await importAsset(asset.path);
      if (this.asset === asset) this.key = key;
    } catch (error) {
      await message(String(error), { title: "Could not load pattern", kind: "error" });
    }
  }

  // Sized like stamps: one image square per map square, times the browser's scale.
  pattern(cellSize: number, scale: number): Pattern | null {
    if (!this.asset || !this.key) return null;
    return { key: this.key, scale: (cellSize / this.asset.pixelsPerCell) * scale };
  }
}
