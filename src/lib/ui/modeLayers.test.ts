import { describe, expect, it } from "vitest";
import { createFloorLayer, createLightingLayer, createMap, createPathLayer, createStructureLayer } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { layerFor, layerKindsFor, layerMode } from "./modeLayers";

function crypt() {
  const map = createMap("Crypt", 10, 10);
  map.layers.push(createLightingLayer("Lighting"));
  return new Editor(map);
}

function kinds(editor: Editor) {
  return editor.map.layers.map((l) => l.kind);
}

describe("layerFor", () => {
  it("puts a new texture layer under the props and lights", () => {
    const editor = crypt();

    layerFor(editor, ["floor"]);

    expect(kinds(editor)).toEqual(["floor", "stamps", "lighting"]);
  });

  it("puts new structures over the textures and under the props", () => {
    const editor = crypt();
    editor.map.layers.unshift(createFloorLayer("Textures"));

    layerFor(editor, ["structure"]);

    expect(kinds(editor)).toEqual(["floor", "structure", "stamps", "lighting"]);
  });

  it("puts new paths over the structures, so they show on room floors", () => {
    const editor = crypt();
    editor.map.layers.unshift(createFloorLayer("Textures"), createStructureLayer("Structures"));

    layerFor(editor, ["paths"]);

    expect(kinds(editor)).toEqual(["floor", "structure", "paths", "stamps", "lighting"]);
  });

  it("puts new structures under the paths already laid", () => {
    const editor = crypt();
    editor.map.layers.unshift(createFloorLayer("Textures"), createPathLayer("Roads"));

    layerFor(editor, ["structure"]);

    expect(kinds(editor)).toEqual(["floor", "structure", "paths", "stamps", "lighting"]);
  });

  it("puts new water over the structures, so it can flood a room", () => {
    const editor = crypt();
    editor.map.layers.unshift(createFloorLayer("Textures"), createStructureLayer("Structures"));

    layerFor(editor, ["water"]);

    expect(kinds(editor)).toEqual(["floor", "structure", "water", "stamps", "lighting"]);
  });

  it("puts new water over the textures and under the paths", () => {
    const editor = crypt();
    editor.map.layers.unshift(createFloorLayer("Textures"), createPathLayer("Roads"));

    layerFor(editor, ["water"]);

    expect(kinds(editor)).toEqual(["floor", "water", "paths", "stamps", "lighting"]);
  });

  it("puts a new lighting layer on top", () => {
    const editor = new Editor(createMap("Crypt", 10, 10));
    editor.map.layers.push(createStructureLayer("Structures"));

    const id = layerFor(editor, ["lighting"]);

    expect(editor.map.layers.at(-1)?.id).toBe(id);
  });

  it("puts a new label layer over the lighting", () => {
    const editor = crypt();

    layerFor(editor, ["labels"]);

    expect(kinds(editor)).toEqual(["stamps", "lighting", "labels"]);
  });

  it("uses the topmost layer of a kind the map already has", () => {
    const editor = crypt();

    expect(layerFor(editor, ["stamps"])).toBe(editor.map.layers[0].id);
    expect(editor.map.layers).toHaveLength(2);
  });

  it("uses any of the kinds a mode can work on before making one", () => {
    const editor = crypt();
    const textures = createFloorLayer("Textures");
    editor.map.layers.unshift(textures);

    expect(layerFor(editor, ["paint", "floor"])).toBe(textures.id);
  });

  it("makes a new layer rather than work on a locked one", () => {
    const editor = crypt();
    editor.map.layers[0].locked = true;

    const id = layerFor(editor, ["stamps"]);

    expect(id).not.toBe(editor.map.layers[0].id);
    expect(editor.map.layers.find((l) => l.id === id)?.name).toBe("Objects");
  });
});

describe("layerKindsFor", () => {
  it("lets Edit mode work on every kind of layer", () => {
    expect(layerKindsFor("edit", null)).toHaveLength(8);
  });

  it("follows Structure mode's tool, and sight walls need no layer", () => {
    expect(layerKindsFor("structure", "floor")).toEqual(["floor"]);
    expect(layerKindsFor("structure", null)).toEqual([]);
  });
});

describe("layerMode", () => {
  it("keeps Scatter on a stamp layer and opens Place otherwise", () => {
    expect(layerMode("stamps", "scatter", "room")).toBe("scatter");
    expect(layerMode("stamps", "light", "room")).toBe("place");
  });

  it("leaves a texture layer to Structure mode while it paints floors", () => {
    expect(layerMode("floor", "structure", "floor")).toBe("structure");
    expect(layerMode("floor", "structure", "room")).toBe("paint");
  });

  it("opens labels in Edit mode, since they have no mode of their own", () => {
    expect(layerMode("labels", "paint", "room")).toBe("edit");
  });
});
