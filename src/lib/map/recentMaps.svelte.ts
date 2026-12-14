import { invoke } from "@tauri-apps/api/core";

// The maps opened or saved most recently, newest first, for File > Open Recent.
class RecentMaps {
  paths = $state<string[]>([]);

  async load() {
    this.paths = await invoke<string[]>("recent_maps");
  }

  async opened(path: string) {
    this.paths = await invoke<string[]>("map_opened", { path });
  }

  async missing(path: string) {
    this.paths = await invoke<string[]>("map_missing", { path });
  }
}

export const recentMaps = new RecentMaps();
