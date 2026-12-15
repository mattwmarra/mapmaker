import type { Action } from "$lib/actions/action";
import type { Pick } from "$lib/assets/pick";
import type { EditableLayer } from "$lib/edit/editable";
import type { Selection } from "$lib/edit/selection";
import type { Editor } from "$lib/map/editor";
import { matchingStamps, type MatchScope } from "./matching";
import { swapArt } from "./swap";

interface Swapping {
  editor: Editor;
  // The stamp selection, which these act on only while a stamp layer is being edited.
  selection: Selection;
  layer: () => EditableLayer | null;
  picked: () => Pick | null;
}

// The stamp's right-click menu lists these too, so each shows its key there.
export function swapActions({ editor, selection, layer, picked }: Swapping): Action[] {
  const selecting = () => layer()?.kind === "stamps" && selection.ids.size > 0;
  const select = (id: string, label: string, scope: MatchScope, keys: string[] = []): Action => ({
    id: `selection.${id}`,
    label,
    group: "Edit",
    scopes: ["edit", "place.selecting"],
    keys,
    enabled: () => selecting() && matchingStamps(editor.map, selection.ids, scope).length > 0,
    run: () => selection.set(matchingStamps(editor.map, selection.ids, scope)),
  });
  return [
    select("selectAssetInRoom", "Select This Asset in Room", "room"),
    select("selectAssetOnLayer", "Select This Asset on Layer", "layer", ["Shift+KeyA"]),
    select("selectAssetEverywhere", "Select This Asset on All Layers", "map"),
    {
      id: "selection.swapArt",
      label: "Swap Art",
      description: "Replaces the selected stamps' art with the asset or group picked in the browser",
      group: "Edit",
      scopes: ["edit", "place.selecting"],
      keys: ["Shift+KeyS"],
      enabled: () => selecting() && picked() !== null,
      run: () => {
        const pick = picked();
        if (pick) swapArt(editor, [...selection.ids], pick);
      },
    },
  ];
}
