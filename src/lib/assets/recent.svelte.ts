import { message } from "@tauri-apps/plugin-dialog";
import { findLibraryAssets, type AssetKind, type Category, type LibraryAsset } from "./library";
import { addRecent, loadRecent, recentFirst, saveRecent, type AssetSort, type Recent } from "./recent";

// Shared by the asset browser and every picker window, so a pick in one moves up in the other.
class RecentAssets {
  sort = $state<AssetSort>("name");
  // Not reactive: a pick should not reshuffle the grid under the pointer.
  private kinds: Recent["kinds"] = {};
  private loading: Promise<void> | null = null;

  load() {
    this.loading ??= loadRecent().then((recent) => {
      this.kinds = recent.kinds;
      this.sort = recent.sort;
    });
    return this.loading;
  }

  paths(kind: AssetKind) {
    return this.kinds[kind] ?? [];
  }

  use(kind: AssetKind, paths: string[]) {
    this.kinds = { ...this.kinds, [kind]: paths.reduce(addRecent, this.paths(kind)) };
    this.save();
  }

  setSort(sort: AssetSort) {
    this.sort = sort;
    this.save();
  }

  private save() {
    saveRecent({ sort: this.sort, kinds: this.kinds }).catch((e) =>
      message(String(e), { title: "Could not save recent assets", kind: "error" }),
    );
  }
}

export const recentAssets = new RecentAssets();

interface Listing {
  kind: AssetKind;
  categories: Category[];
  assets: LibraryAsset[];
}

// Sorted again only when the listing or the sort changes, not on each pick, so thumbnails stay put and a Shift+click
// range covers what it looked like it would. Recent assets come from every source, newest first.
export function sortedAssets(listing: () => Listing) {
  let sorted = $state.raw<LibraryAsset[]>([]);
  recentAssets.load();
  $effect(() => {
    const { kind, categories, assets } = listing();
    if (recentAssets.sort === "name") {
      sorted = assets;
      return;
    }
    let stale = false;
    findLibraryAssets(recentAssets.paths(kind)).then((found) => {
      if (!stale) sorted = recentFirst(found.filter((a) => categories.includes(a.category)), assets);
    });
    return () => {
      stale = true;
    };
  });
  return () => sorted;
}
