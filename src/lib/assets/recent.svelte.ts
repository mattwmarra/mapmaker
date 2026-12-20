import { message } from "$lib/ui/dialogs";
import type { AssetKind, LibraryQuery } from "./library";
import { addRecent, loadRecent, saveRecent, type AssetSort, type Recent } from "./recent";

// Shared by the asset browser and every picker window, so a pick in one moves up in the other.
class RecentAssets {
  sort = $state<AssetSort>("name");
  // A search ranks by relevance until another sort is chosen during one. Kept for the session only, since the saved
  // sort is the one for browsing.
  relevance = $state(true);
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

  sortFor(searching: boolean): LibraryQuery["sort"] {
    return searching && this.relevance ? "relevance" : this.sort;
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
