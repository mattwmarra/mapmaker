import type { Action } from "$lib/actions/action";

// Selecting works in Edit mode, and in Place mode with nothing picked, where a click selects stamps.
export const selecting = ["edit", "place.selecting"];

interface SelectionKeys {
  // Backs out one step in whichever mode is active, ending with putting down what was being placed.
  escape: () => void;
  remove: () => void;
  canRemove: () => boolean;
  selectAll: () => void;
  canSelectAll: () => boolean;
}

// Each mode keeps its own selection, so the page decides what these act on. Named, since the Edit menu lists them.
export function selectionActions({ escape, remove, canRemove, selectAll, canSelectAll }: SelectionKeys) {
  return {
    escape: { id: "selection.escape", label: "Deselect", group: "Edit", scopes: ["global"], keys: ["Escape"], run: escape },
    remove: {
      id: "selection.delete",
      label: "Delete",
      group: "Edit",
      scopes: [...selecting, "light", "structure"],
      keys: ["Delete", "Backspace"],
      enabled: canRemove,
      run: remove,
    },
    // Everywhere, since Select All takes the builder into Edit mode on whatever layer is active.
    selectAll: {
      id: "selection.selectAll",
      label: "Select All",
      group: "Edit",
      scopes: ["global"],
      keys: ["Ctrl+KeyA"],
      enabled: canSelectAll,
      run: selectAll,
    },
  } satisfies Record<string, Action>;
}
