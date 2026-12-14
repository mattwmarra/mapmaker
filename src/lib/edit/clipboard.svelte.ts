import type { Stamp } from "$lib/map/document";

// Shared by the menus, the keys and the edit tool, and outlives any one layer, so stamps copied on one paste onto another.
export class StampClipboard {
  stamps = $state.raw<Stamp[]>([]);

  copy(stamps: Stamp[]) {
    this.stamps = stamps.map((s) => ({ ...s }));
  }
}
