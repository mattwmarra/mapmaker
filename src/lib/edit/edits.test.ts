import { describe, expect, it } from "vitest";
import type { Point } from "$lib/canvas/viewport";
import { createMap, createPaintLayer, stampLayer } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { paintEditable } from "$lib/paint/paintEditable";
import { createStamp } from "$lib/stamps/stamp";
import { stampEditable } from "$lib/stamps/stampEditable";
import { Clipboard } from "./clipboard.svelte";
import { canPaste, copyItems, cutItems, duplicateItems, nudgeDistance, nudgeItems, pasteItems } from "./edits";
import { Selection } from "./selection";

// A map of 100 pixel squares with a selected stamp at each point.
function selectedAt(...points: Point[]) {
  const map = createMap("Crypt", 10, 10, 100);
  const layerId = map.layers[0].id;
  const stamps = points.map((point) => createStamp("chair.png", point, 1));
  stampLayer(map, layerId).stamps.push(...stamps);
  const selection = new Selection();
  selection.set(stamps.map((s) => s.id));
  const editor = new Editor(map);
  const positions = () => stampLayer(editor.map, layerId).stamps.map(({ x, y }) => ({ x, y }));
  return { editor, layerId, layer: stampEditable(editor, layerId), selection, clipboard: new Clipboard(), positions };
}

describe("edits", () => {
  it("duplicates the selection one square over and selects the copies", () => {
    const { editor, layerId, layer, selection, positions } = selectedAt({ x: 150, y: 150 });

    duplicateItems(editor, layer, selection);

    expect(positions()).toEqual([
      { x: 150, y: 150 },
      { x: 250, y: 250 },
    ]);
    expect([...selection.ids]).toEqual([stampLayer(editor.map, layerId).stamps[1].id]);
  });

  it("adds no undo step when duplicating with nothing selected", () => {
    const { editor, layer, selection } = selectedAt({ x: 150, y: 150 });
    selection.set([]);

    duplicateItems(editor, layer, selection);

    expect(editor.canUndo).toBe(false);
  });

  it("nudges by whole squares with snapping and by a tenth of one without", () => {
    expect(nudgeDistance(100, true, false)).toBe(100);
    expect(nudgeDistance(100, true, true)).toBe(500);
    expect(nudgeDistance(100, false, false)).toBe(10);
    expect(nudgeDistance(100, false, true)).toBe(100);
  });

  it("nudges the selection as one undo step per press", () => {
    const { editor, layer, selection, positions } = selectedAt({ x: 150, y: 150 });

    nudgeItems(editor, layer, selection, { x: 100, y: 0 });
    nudgeItems(editor, layer, selection, { x: 100, y: 0 });
    editor.undo();

    expect(positions()).toEqual([{ x: 250, y: 150 }]);
  });

  it("cuts the selection onto the clipboard and brings it back in one undo", () => {
    const { editor, layer, selection, clipboard, positions } = selectedAt({ x: 150, y: 150 }, { x: 350, y: 150 });

    cutItems(editor, layer, selection, clipboard);

    expect(positions()).toEqual([]);
    expect(clipboard.copied?.items).toHaveLength(2);
    editor.undo();
    expect(positions()).toHaveLength(2);
  });

  it("pastes centered on the cursor, a whole number of squares away when snapping", () => {
    const { editor, layer, selection, clipboard, positions } = selectedAt({ x: 150, y: 150 }, { x: 350, y: 150 });
    cutItems(editor, layer, selection, clipboard);

    pasteItems(editor, layer, selection, clipboard, { x: 640, y: 520 }, true);

    expect(positions()).toEqual([
      { x: 550, y: 550 },
      { x: 750, y: 550 },
    ]);
    expect(selection.ids.size).toBe(2);
  });

  it("pastes exactly on the cursor without snapping", () => {
    const { editor, layer, selection, clipboard, positions } = selectedAt({ x: 150, y: 150 });
    cutItems(editor, layer, selection, clipboard);

    pasteItems(editor, layer, selection, clipboard, { x: 640, y: 520 }, false);

    expect(positions()).toEqual([{ x: 640, y: 520 }]);
  });

  it("fans repeated pastes out a square at a time when the cursor is off the map", () => {
    const { editor, layer, selection, clipboard, positions } = selectedAt({ x: 150, y: 150 });
    cutItems(editor, layer, selection, clipboard);

    pasteItems(editor, layer, selection, clipboard, null, true);
    pasteItems(editor, layer, selection, clipboard, null, true);

    expect(positions()).toEqual([
      { x: 250, y: 250 },
      { x: 350, y: 350 },
    ]);
  });

  it("refuses to paste stamps onto a layer of another kind", () => {
    const { editor, layer, selection, clipboard } = selectedAt({ x: 150, y: 150 });
    const paint = createPaintLayer("Paint");
    editor.map.layers.push(paint);
    const painting = paintEditable(editor, paint.id);
    copyItems(layer, selection, clipboard);

    pasteItems(editor, painting, selection, clipboard, null, true);

    expect(canPaste(painting, clipboard)).toBe(false);
    expect(paint.marks).toEqual([]);
    expect(editor.canUndo).toBe(false);
  });
});
