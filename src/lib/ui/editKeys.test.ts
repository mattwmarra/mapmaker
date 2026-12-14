import { describe, expect, it } from "vitest";
import { Clipboard } from "$lib/edit/clipboard.svelte";
import { Selection } from "$lib/edit/selection";
import { QUARTER_TURN, ROTATION_SNAP } from "$lib/edit/transform";
import { createMap, stampLayer } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { Orientation } from "$lib/stamps/orientation";
import { createStamp } from "$lib/stamps/stamp";
import { stampEditable } from "$lib/stamps/stampEditable";
import { editKey, placeStampKey } from "./editKeys";

function press(key: string, modifiers: Partial<KeyboardEvent> = {}) {
  return { key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...modifiers } as KeyboardEvent;
}

// One selected stamp at (150, 150) on a map of 100 pixel squares.
function editing(snap: boolean) {
  const map = createMap("Crypt", 10, 10, 100);
  const layerId = map.layers[0].id;
  const stamp = createStamp("chair.png", { x: 150, y: 150 }, 1);
  stampLayer(map, layerId).stamps.push(stamp);
  const selection = new Selection();
  selection.set([stamp.id]);
  const editor = new Editor(map);
  const keys = { editor, layer: stampEditable(editor, layerId), selection, clipboard: new Clipboard(), snap, cursor: null };
  const stamps = () => stampLayer(editor.map, layerId).stamps;
  return { keys, stamps };
}

describe("edit keys", () => {
  it("nudges a square with snapping and five with Shift", () => {
    const { keys, stamps } = editing(true);

    editKey(press("ArrowRight"), keys);
    editKey(press("ArrowDown", { shiftKey: true }), keys);

    expect(stamps()[0]).toMatchObject({ x: 250, y: 650 });
  });

  it("duplicates with Ctrl+D", () => {
    const { keys, stamps } = editing(true);

    expect(editKey(press("d", { ctrlKey: true }), keys)).toBe(true);
    expect(stamps()).toHaveLength(2);
  });

  it("leaves keys it has no use for to the page", () => {
    const { keys } = editing(true);

    expect(editKey(press("z", { ctrlKey: true }), keys)).toBe(false);
    expect(editKey(press("Tab"), keys)).toBe(false);
  });

  it("turns the next stamp a quarter with R, back with Shift+R and by 15 degrees with Alt", () => {
    const orientation = new Orientation();

    placeStampKey(press("r"), orientation);
    expect(orientation.rotation).toBeCloseTo(QUARTER_TURN);
    placeStampKey(press("R", { shiftKey: true }), orientation);
    expect(orientation.rotation).toBeCloseTo(0);
    placeStampKey(press("r", { altKey: true }), orientation);
    expect(orientation.rotation).toBeCloseTo(ROTATION_SNAP);
  });

  it("flips the next stamp with F", () => {
    const orientation = new Orientation();

    placeStampKey(press("f"), orientation);

    expect(orientation.flipX).toBe(true);
  });
});
