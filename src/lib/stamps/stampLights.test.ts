import { describe, expect, it } from "vitest";
import { defaultLightSettings } from "$lib/lighting/light";
import { together } from "$lib/map/commands";
import { createLightingLayer, createMap, type LightingLayer } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { updateTraits } from "$lib/traits/commands";
import { noTraits, type AssetTraits } from "$lib/traits/traits";
import { createStamp } from "./stamp";
import { stampEditable } from "./stampEditable";
import { placeStamps, traitLights } from "./stampLights";

// A map whose torches give off a light reaching two squares, with one torch placed on it.
function litMap() {
  const map = createMap("Crypt", 8, 8, 100);
  map.traits.torch = { ...noTraits(), light: { ...defaultLightSettings(), reach: 2 } };
  const editor = new Editor(map);
  const layerId = map.layers[0].id;
  const torch = createStamp("torch", { x: 150, y: 150 }, 1);
  editor.run(placeStamps(map, layerId, [torch]));
  return { editor, layerId, torch, stamps: stampEditable(editor, layerId) };
}

const lightingLayers = (editor: Editor) => editor.map.layers.filter((l): l is LightingLayer => l.kind === "lighting");
const lights = (editor: Editor) => lightingLayers(editor).flatMap((l) => l.lights);

describe("stamps that carry a light", () => {
  it("places the light on a new lighting layer, centered on the stamp", () => {
    const { editor, torch } = litMap();

    expect(lightingLayers(editor)).toHaveLength(1);
    expect(lights(editor)).toEqual([expect.objectContaining({ stamp: torch.id, x1: 150, y1: 150, x2: 350, y2: 150 })]);
  });

  it("uses the lighting layer the map already has", () => {
    const map = createMap("Crypt", 8, 8, 100);
    map.traits.torch = { ...noTraits(), light: { ...defaultLightSettings(), reach: 2 } };
    map.layers.push(createLightingLayer("Lighting"));

    new Editor(map).run(placeStamps(map, map.layers[0].id, [createStamp("torch", { x: 0, y: 0 }, 1)]));

    expect(map.layers).toHaveLength(2);
  });

  it("places a stamp without a light on its own", () => {
    const map = createMap("Crypt", 8, 8, 100);

    new Editor(map).run(placeStamps(map, map.layers[0].id, [createStamp("crate", { x: 0, y: 0 }, 1)]));

    expect(map.layers).toHaveLength(1);
  });

  it("takes back the torch, its light and the layer made for it in one undo", () => {
    const { editor } = litMap();

    editor.undo();

    expect(editor.map.layers).toHaveLength(1);
    expect(editor.map.layers[0]).toMatchObject({ stamps: [] });
  });

  it("moves the light with its stamp, and back in one undo", () => {
    const { editor, torch, stamps } = litMap();

    editor.run(stamps.grab([torch.id])({ kind: "move", offset: { x: 100, y: -50 } })!.command);
    expect(lights(editor)[0]).toMatchObject({ x1: 250, y1: 100, x2: 450, y2: 100 });

    editor.undo();
    expect(lights(editor)[0]).toMatchObject({ x1: 150, y1: 150, x2: 350, y2: 150 });
    expect(editor.map.layers[0]).toMatchObject({ stamps: [{ x: 150, y: 150 }] });
  });

  it("keeps a light moved off center in Light mode where it was on the stamp", () => {
    const { editor, torch, stamps } = litMap();
    Object.assign(lights(editor)[0], { x1: 160, x2: 360 });

    editor.run(stamps.grab([torch.id])({ kind: "move", offset: { x: 100, y: 0 } })!.command);

    expect(lights(editor)[0]).toMatchObject({ x1: 260, x2: 460 });
  });

  it("deletes the light with its stamp, and brings both back in one undo", () => {
    const { editor, torch, stamps } = litMap();

    editor.run(stamps.remove([torch.id]));
    expect(lights(editor)).toEqual([]);

    editor.undo();
    expect(lights(editor)).toEqual([expect.objectContaining({ stamp: torch.id })]);
  });

  it("gives a duplicated torch a light of its own", () => {
    const { editor, torch, stamps } = litMap();

    const copy = stamps.paste(stamps.copy([torch.id]), { x: 100, y: 100 });
    editor.run(copy.command);

    expect(lights(editor)).toEqual([
      expect.objectContaining({ stamp: torch.id, x1: 150 }),
      expect.objectContaining({ stamp: copy.ids[0], x1: 250, y1: 250 }),
    ]);
  });

  it("pastes a cut torch back lit", () => {
    const { editor, torch, stamps } = litMap();
    const copied = stamps.copy([torch.id]);
    editor.run(stamps.remove([torch.id]));

    const pasted = stamps.paste(copied, { x: 0, y: 0 });
    editor.run(pasted.command);

    expect(lights(editor)).toEqual([expect.objectContaining({ stamp: pasted.ids[0], x1: 150 })]);
  });
});

// A map with two jars on it, whose image gives off no light yet.
function jarMap() {
  const map = createMap("Crypt", 8, 8, 100);
  const editor = new Editor(map);
  const layerId = map.layers[0].id;
  const jars = [createStamp("jar", { x: 150, y: 150 }, 1), createStamp("jar", { x: 450, y: 150 }, 1)];
  editor.run(placeStamps(map, layerId, jars));
  return { editor, jars, stamps: stampEditable(editor, layerId) };
}

function changeJarTraits(editor: Editor, change: Partial<AssetTraits>) {
  editor.run(together([updateTraits(["jar"], change), ...traitLights(editor.map, ["jar"], change)]));
}

const jarLight = { ...defaultLightSettings(), reach: 2 };

describe("an image's light trait", () => {
  it("lights every stamp of the image, and takes the lights and their layer back in one undo", () => {
    const { editor, jars } = jarMap();

    changeJarTraits(editor, { light: jarLight });
    expect(lights(editor)).toEqual([
      expect.objectContaining({ stamp: jars[0].id, x1: 150, x2: 350 }),
      expect.objectContaining({ stamp: jars[1].id, x1: 450, x2: 650 }),
    ]);

    editor.undo();
    expect(editor.map.layers).toHaveLength(1);
  });

  it("moves a stamp's light along when the stamp moves", () => {
    const { editor, jars, stamps } = jarMap();
    changeJarTraits(editor, { light: jarLight });

    editor.run(stamps.grab([jars[0].id])({ kind: "move", offset: { x: 100, y: -50 } })!.command);

    expect(lights(editor)[0]).toMatchObject({ x1: 250, y1: 100, x2: 450, y2: 100 });
  });

  it("puts the lights out when the image stops giving off light", () => {
    const { editor } = jarMap();
    changeJarTraits(editor, { light: jarLight });

    changeJarTraits(editor, { light: null });

    expect(lights(editor)).toEqual([]);
  });

  it("changes only the setting changed, with reach in squares", () => {
    const { editor } = jarMap();
    changeJarTraits(editor, { light: jarLight });
    lights(editor)[0].intensity = 0.5;

    changeJarTraits(editor, { light: { ...jarLight, reach: 3 } });

    expect(lights(editor)[0]).toMatchObject({ intensity: 0.5, x2: 450, y2: 150 });
  });
});
