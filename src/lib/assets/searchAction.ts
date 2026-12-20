import type { Action } from "$lib/actions/action";

// Undefined while the browser shows no search, as for sight walls.
export function searchAssetsAction(search: () => HTMLInputElement | undefined): Action {
  return {
    id: "assets.search",
    label: "Search Assets",
    description: "Jump to the asset browser's search box",
    group: "Assets",
    scopes: ["global"],
    keys: ["Slash", "Ctrl+KeyF"],
    enabled: () => search() !== undefined,
    run: () => search()?.select(),
  };
}
