import type { Point } from "$lib/canvas/viewport";
import { addStamps, removeStamps, updateStamps } from "$lib/map/commands";
import type { Stamp } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { shortcut, type MenuEntry } from "$lib/ui/menu";
import type { StampClipboard } from "./clipboard.svelte";
import { selectedStamps, type Selection } from "./selection";
import { duplicated, mirrored, moved } from "./transform";

// In squares. Snapping steps whole squares so stamps stay on the grid; without it a tenth of a square is fine enough
// to line things up by eye, where a single map pixel would take hundreds of presses to cross a square.
const NUDGE = 1;
const LARGE_NUDGE = 5;
const FREE_NUDGE = 0.1;
const LARGE_FREE_NUDGE = 1;

function addSelected(editor: Editor, layerId: string, selection: Selection, stamps: Stamp[]) {
  editor.run(addStamps(layerId, stamps));
  selection.set(stamps.map((s) => s.id));
}

// A whole square over, so the copy of a stamp on the grid is on the grid too.
export function duplicateStamps(editor: Editor, layerId: string, selection: Selection) {
  const stamps = selectedStamps(editor.map, layerId, selection.ids);
  if (stamps.length === 0) return;
  const cell = editor.map.cellSize;
  addSelected(editor, layerId, selection, duplicated(stamps, { x: cell, y: cell }));
}

export function flipStamps(editor: Editor, layerId: string, selection: Selection) {
  const stamps = selectedStamps(editor.map, layerId, selection.ids);
  if (stamps.length > 0) editor.run(updateStamps(layerId, mirrored(stamps)));
}

export function nudgeDistance(cellSize: number, snap: boolean, large: boolean) {
  const squares = snap ? (large ? LARGE_NUDGE : NUDGE) : large ? LARGE_FREE_NUDGE : FREE_NUDGE;
  return squares * cellSize;
}

// Every press is its own undo step, so undo walks back the same presses the builder made.
export function nudgeStamps(editor: Editor, layerId: string, selection: Selection, offset: Point) {
  const stamps = selectedStamps(editor.map, layerId, selection.ids);
  if (stamps.length > 0) editor.run(updateStamps(layerId, moved(stamps, offset)));
}

export function copyStamps(editor: Editor, layerId: string, selection: Selection, clipboard: StampClipboard) {
  const stamps = selectedStamps(editor.map, layerId, selection.ids);
  if (stamps.length > 0) clipboard.copy(stamps);
}

export function cutStamps(editor: Editor, layerId: string, selection: Selection, clipboard: StampClipboard) {
  const stamps = selectedStamps(editor.map, layerId, selection.ids);
  if (stamps.length === 0) return;
  clipboard.copy(stamps);
  editor.run(removeStamps(layerId, stamps.map((s) => s.id)));
}

// Centers the stamps on the point. With no point, such as when pasting from the menu bar, they go one square past
// where they last landed, so pasting again fans them out instead of piling them up. Snapping keeps them a whole
// number of squares from where they were copied, so stamps that were on the grid stay on it.
export function pasteOffset(stamps: Stamp[], at: Point | null, cellSize: number, snap: boolean): Point {
  if (!at) return { x: cellSize, y: cellSize };
  const xs = stamps.map((s) => s.x);
  const ys = stamps.map((s) => s.y);
  const offset = { x: at.x - (Math.min(...xs) + Math.max(...xs)) / 2, y: at.y - (Math.min(...ys) + Math.max(...ys)) / 2 };
  if (!snap) return offset;
  return { x: Math.round(offset.x / cellSize) * cellSize, y: Math.round(offset.y / cellSize) * cellSize };
}

export function pasteStamps(
  editor: Editor,
  layerId: string,
  selection: Selection,
  clipboard: StampClipboard,
  at: Point | null,
  snap: boolean,
) {
  if (clipboard.stamps.length === 0) return;
  const pasted = duplicated(clipboard.stamps, pasteOffset(clipboard.stamps, at, editor.map.cellSize, snap));
  clipboard.copy(pasted);
  addSelected(editor, layerId, selection, pasted);
}

// Shared by the Edit menu and the stamp right-click menu. A null layer is one that cannot be edited, which disables them all.
export function clipboardMenu(
  editor: Editor,
  layerId: string | null,
  selection: Selection,
  clipboard: StampClipboard,
  snap: boolean,
  at: () => Point | null,
): MenuEntry[] {
  const selected = layerId !== null && selection.ids.size > 0;
  const run = (edit: (layerId: string) => void) => () => {
    if (layerId) edit(layerId);
  };
  return [
    { label: "Cut", shortcut: shortcut("X"), disabled: !selected, action: run((id) => cutStamps(editor, id, selection, clipboard)) },
    { label: "Copy", shortcut: shortcut("C"), disabled: !selected, action: run((id) => copyStamps(editor, id, selection, clipboard)) },
    {
      label: "Paste",
      shortcut: shortcut("V"),
      disabled: layerId === null || clipboard.stamps.length === 0,
      action: run((id) => pasteStamps(editor, id, selection, clipboard, at(), snap)),
    },
    { label: "Duplicate", shortcut: shortcut("D"), disabled: !selected, action: run((id) => duplicateStamps(editor, id, selection)) },
  ];
}
