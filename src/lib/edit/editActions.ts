import type { Action } from "$lib/actions/action";
import type { Point } from "$lib/canvas/viewport";
import type { Editor } from "$lib/map/editor";
import type { Clipboard } from "./clipboard.svelte";
import type { EditableLayer } from "./editable";
import { copyItems, cutItems, duplicateItems, flipItems, nudgeDistance, nudgeItems, pasteItems } from "./edits";
import type { Selection } from "./selection";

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

export interface Editing {
  editor: Editor;
  clipboard: Clipboard;
  // The active layer while it is being edited, otherwise null.
  layer: () => EditableLayer | null;
  selection: () => Selection;
  snap: () => boolean;
  cursor: () => Point | null;
}

const arrows = [
  { way: "Left", x: -1, y: 0 },
  { way: "Right", x: 1, y: 0 },
  { way: "Up", x: 0, y: -1 },
  { way: "Down", x: 0, y: 1 },
];

export function editActions({ editor, clipboard, layer, selection, snap, cursor }: Editing): Action[] {
  const editing = (id: string, label: string, keys: string[], edit: (layer: EditableLayer) => void): Action => ({
    id: `selection.${id}`,
    label,
    group: "Edit",
    scopes: selecting,
    keys,
    enabled: () => layer() !== null,
    run: () => {
      const editable = layer();
      if (editable) edit(editable);
    },
  });
  // Shift nudges five squares at a time, or a whole square without snapping.
  const nudges = arrows.flatMap(({ way, x, y }) =>
    [false, true].map((far): Action => {
      const id = far ? `nudge${way}Far` : `nudge${way}`;
      const label = far ? `Nudge ${way} Far` : `Nudge ${way}`;
      const key = far ? `Shift+Arrow${way}` : `Arrow${way}`;
      const nudge = (l: EditableLayer) => {
        const step = nudgeDistance(editor.map.cellSize, snap(), far);
        nudgeItems(editor, l, selection(), { x: x * step, y: y * step });
      };
      return { ...editing(id, label, [key], nudge), repeat: true };
    }),
  );
  return [
    editing("cut", "Cut", ["Ctrl+KeyX"], (l) => cutItems(editor, l, selection(), clipboard)),
    editing("copy", "Copy", ["Ctrl+KeyC"], (l) => copyItems(l, selection(), clipboard)),
    editing("paste", "Paste", ["Ctrl+KeyV"], (l) => pasteItems(editor, l, selection(), clipboard, cursor(), snap())),
    editing("duplicate", "Duplicate", ["Ctrl+KeyD"], (l) => duplicateItems(editor, l, selection())),
    editing("flip", "Flip", ["KeyF"], (l) => flipItems(editor, l, selection())),
    ...nudges,
  ];
}
