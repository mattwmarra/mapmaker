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
import type { Editor } from "$lib/map/editor";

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

// The keys for editing stamps, kept together so they can move into a key map as one piece. True when the key was used.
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
