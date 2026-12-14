import type { Action } from "$lib/actions/action";

export function groupAssetsAction(canGroup: () => boolean, group: () => void): Action {
  return {
    id: "assets.group",
    label: "Group Selected Assets",
    group: "Assets",
    scopes: ["global"],
    keys: ["Ctrl+KeyG"],
    enabled: canGroup,
    run: group,
  };
}
