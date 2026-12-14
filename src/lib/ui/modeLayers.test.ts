import { describe, expect, it } from "vitest";
import { createLightingLayer, createMap } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { layerFor } from "./modeLayers";

describe("layerFor", () => {
  it("puts a layer it makes on top of the stack", () => {
    const map = createMap("Crypt", 10, 10);
    map.layers.push(createLightingLayer("Lighting"));
    const editor = new Editor(map);

    const id = layerFor(editor, "floor");

    expect(editor.map.layers.at(-1)?.id).toBe(id);
  });

  it("uses the topmost layer of a kind the map already has", () => {
    const map = createMap("Crypt", 10, 10);
    const editor = new Editor(map);

    expect(layerFor(editor, "stamps")).toBe(map.layers[0].id);
    expect(editor.map.layers).toHaveLength(1);
  });
});
