import { describe, expect, it } from "vitest";
import { createMap, createPaintLayer } from "$lib/map/document";
import { parseMap } from "$lib/map/parseMap";
import { Editor } from "$lib/map/editor";
import { rectangleShape } from "$lib/shapes/shapes";
import { createMask, invertedMask, maskStroke } from "./mask";
import { maskMenu, masking } from "./masking.svelte";

function painted() {
  const map = createMap("Cave", 10, 10, 100);
  map.layers.push(createPaintLayer("Moss"));
  const editor = new Editor(map);
  const layer = () => editor.map.layers[1];
  const choose = (label: string) => {
    const entry = maskMenu(editor, layer()).find((e) => e !== "separator" && e.label === label);
    if (!entry || entry === "separator") throw new Error(`No ${label} entry`);
    entry.action();
  };
  return { editor, layer, choose };
}

describe("layer masks", () => {
  it("adds a mask that shows everything and makes it the target", () => {
    const { layer, choose } = painted();

    choose("Add Mask: Reveal All");

    expect(layer().mask).toEqual({ on: true, shows: true, strokes: [] });
    expect(masking.layerId).toBe(layer().id);
  });

  it("turns a mask off and back on without losing its strokes", () => {
    const { layer, choose } = painted();
    choose("Add Mask: Hide All");
    const stroke = maskStroke(rectangleShape({ x: 0, y: 0 }, { x: 100, y: 100 }), false, 0, 1);
    layer().mask!.strokes = [stroke];

    choose("Disable Mask");
    expect(layer().mask).toMatchObject({ on: false, strokes: [stroke] });
    choose("Enable Mask");
    expect(layer().mask).toMatchObject({ on: true, strokes: [stroke] });
  });

  it("deletes a mask in one undoable step and stops targeting it", () => {
    const { editor, layer, choose } = painted();
    choose("Add Mask: Reveal All");

    choose("Delete Mask");
    expect(layer().mask).toBeNull();
    expect(masking.layerId).toBeNull();

    editor.undo();
    expect(layer().mask).toEqual(createMask(true));
  });

  it("inverts what shows and what each stroke does", () => {
    const hiding = maskStroke(rectangleShape({ x: 0, y: 0 }, { x: 100, y: 100 }), true, 50, 0.5);

    const inverted = invertedMask({ ...createMask(true), strokes: [hiding] });

    expect(inverted.shows).toBe(false);
    expect(inverted.strokes).toEqual([{ ...hiding, hides: false }]);
  });

  it("opens layers from before masks unmasked", () => {
    const map = createMap("Cave", 10, 10, 100);
    const older: Partial<typeof map.layers[0]> = { ...map.layers[0] };
    delete older.mask;

    expect(parseMap(JSON.stringify({ ...map, layers: [older] })).layers[0].mask).toBeNull();
  });
});
