import type { Point } from "$lib/canvas/viewport";
import type { StampClipboard } from "$lib/edit/clipboard.svelte";
import type { Selection } from "$lib/edit/selection";
import {
  copyStamps,
  cutStamps,
  duplicateStamps,
  flipStamps,
  nudgeDistance,
  nudgeStamps,
  pasteStamps,
} from "$lib/edit/stampEdits";
import { QUARTER_TURN, ROTATION_SNAP } from "$lib/edit/transform";
import type { Editor } from "$lib/map/editor";
import type { Orientation } from "$lib/stamps/orientation";

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

export interface StampEditing {
  editor: Editor;
  layerId: string;
  selection: Selection;
  clipboard: StampClipboard;
  snap: boolean;
  cursor: Point | null;
}

// The keys for editing and placing stamps are kept together, so they can move into a key map as one piece.
// Each returns true when it used the key.
export function editStampKey(event: KeyboardEvent, { editor, layerId, selection, clipboard, snap, cursor }: StampEditing) {
  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey) {
    if (key === "d") duplicateStamps(editor, layerId, selection);
    else if (key === "c") copyStamps(editor, layerId, selection, clipboard);
    else if (key === "x") cutStamps(editor, layerId, selection, clipboard);
    else if (key === "v") pasteStamps(editor, layerId, selection, clipboard, cursor, snap);
    else return false;
    return true;
  }
  const arrow = ARROWS[event.key];
  if (arrow) {
    const step = nudgeDistance(editor.map.cellSize, snap, event.shiftKey);
    nudgeStamps(editor, layerId, selection, { x: arrow.x * step, y: arrow.y * step });
  } else if (key === "f") {
    flipStamps(editor, layerId, selection);
  } else {
    return false;
  }
  return true;
}

// R turns the next stamp a quarter turn clockwise and Shift+R back, since most furniture sits square to the walls and
// the grid. Alt turns by 15 degrees instead, for the odd chair or crate set at an angle.
export function placeStampKey(event: KeyboardEvent, orientation: Orientation) {
  const key = event.key.toLowerCase();
  if (key === "r") {
    const step = event.altKey ? ROTATION_SNAP : QUARTER_TURN;
    orientation.turn(event.shiftKey ? -step : step);
  } else if (key === "f") {
    orientation.flip();
  } else {
    return false;
  }
  return true;
}
