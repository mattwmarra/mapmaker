import type { Point } from "$lib/canvas/viewport";
import type { Editor } from "$lib/map/editor";
import type { MenuEntry } from "$lib/ui/menu";
import type { Clipboard } from "./clipboard.svelte";
import type { Edit, EditableLayer } from "./editable";
import type { Selection } from "./selection";

// In squares. Snapping steps whole squares so items stay on the grid; without it a tenth of a square is fine enough
// to line things up by eye, where a single map pixel would take hundreds of presses to cross a square.
const NUDGE = 1;
const LARGE_NUDGE = 5;
const FREE_NUDGE = 0.1;
const LARGE_FREE_NUDGE = 1;

function runSelected(editor: Editor, selection: Selection, edit: Edit | null) {
  if (!edit) return;
  editor.run(edit.command);
  selection.set(edit.ids);
}

// A whole square over, so the copy of an item on the grid is on the grid too.
export function duplicateItems(editor: Editor, layer: EditableLayer, selection: Selection) {
  // A door or window copies as nothing, since it only exists in a wall.
  const copied = layer.copy([...selection.ids]);
  if (copied.items.length === 0) return;
  const cell = editor.map.cellSize;
  runSelected(editor, selection, layer.paste(copied, { x: cell, y: cell }));
}

export function flipItems(editor: Editor, layer: EditableLayer, selection: Selection) {
  if (selection.ids.size > 0) runSelected(editor, selection, layer.grab([...selection.ids])({ kind: "flip" }));
}

export function nudgeDistance(cellSize: number, snap: boolean, large: boolean) {
  const squares = snap ? (large ? LARGE_NUDGE : NUDGE) : large ? LARGE_FREE_NUDGE : FREE_NUDGE;
  return squares * cellSize;
}

// Every press is its own undo step, so undo walks back the same presses the builder made.
export function nudgeItems(editor: Editor, layer: EditableLayer, selection: Selection, offset: Point) {
  if (selection.ids.size > 0) runSelected(editor, selection, layer.grab([...selection.ids])({ kind: "move", offset }));
}

export function copyItems(layer: EditableLayer, selection: Selection, clipboard: Clipboard) {
  const copied = layer.copy([...selection.ids]);
  if (copied.items.length > 0) clipboard.copied = copied;
}

export function cutItems(editor: Editor, layer: EditableLayer, selection: Selection, clipboard: Clipboard) {
  if (selection.ids.size === 0) return;
  copyItems(layer, selection, clipboard);
  editor.run(layer.remove([...selection.ids]));
}

// Centers the items on the point. With no point, such as when pasting from the menu bar, they go one square past
// where they last landed, so pasting again fans them out instead of piling them up. Snapping keeps them a whole
// number of squares from where they were copied, so items that were on the grid stay on it.
export function pasteOffset(center: Point, at: Point | null, cellSize: number, snap: boolean): Point {
  if (!at) return { x: cellSize, y: cellSize };
  const offset = { x: at.x - center.x, y: at.y - center.y };
  if (!snap) return offset;
  return { x: Math.round(offset.x / cellSize) * cellSize, y: Math.round(offset.y / cellSize) * cellSize };
}

export function canPaste(layer: EditableLayer | null, clipboard: Clipboard) {
  return layer !== null && clipboard.copied?.kind === layer.kind;
}

export function pasteItems(
  editor: Editor,
  layer: EditableLayer,
  selection: Selection,
  clipboard: Clipboard,
  at: Point | null,
  snap: boolean,
) {
  const copied = clipboard.copied;
  if (copied?.kind !== layer.kind) return;
  runSelected(editor, selection, layer.paste(copied, pasteOffset(copied.center, at, editor.map.cellSize, snap)));
  copyItems(layer, selection, clipboard);
}

// Shared by the Edit menu and the right-click menu. A null layer is one that cannot be edited, which disables them all.
export function clipboardMenu(
  editor: Editor,
  layer: EditableLayer | null,
  selection: Selection,
  clipboard: Clipboard,
  snap: boolean,
  at: () => Point | null,
): MenuEntry[] {
  const selected = layer !== null && selection.ids.size > 0;
  const run = (edit: (layer: EditableLayer) => void) => () => {
    if (layer) edit(layer);
  };
  return [
    { label: "Cut", shortcutId: "selection.cut", disabled: !selected, action: run((l) => cutItems(editor, l, selection, clipboard)) },
    { label: "Copy", shortcutId: "selection.copy", disabled: !selected, action: run((l) => copyItems(l, selection, clipboard)) },
    {
      label: "Paste",
      shortcutId: "selection.paste",
      disabled: !canPaste(layer, clipboard),
      action: run((l) => pasteItems(editor, l, selection, clipboard, at(), snap)),
    },
    { label: "Duplicate", shortcutId: "selection.duplicate", disabled: !selected, action: run((l) => duplicateItems(editor, l, selection)) },
  ];
}
