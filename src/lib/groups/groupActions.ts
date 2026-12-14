import type { Action } from "$lib/actions/action";
import type { Pick } from "$lib/assets/pick";

// Groups the assets picked together in the browser, so a pick that is already a group has nothing to add.
export function groupAssetsAction(picked: () => Pick | null, group: () => void): Action {
  return {
    id: "assets.group",
    label: "Group Selected Assets",
    group: "Assets",
    scopes: ["global"],
    keys: ["Ctrl+KeyG"],
    enabled: () => {
      const pick = picked();
      return pick !== null && pick.groupId === null && pick.assets.length > 0;
    },
    run: group,
  };
}
