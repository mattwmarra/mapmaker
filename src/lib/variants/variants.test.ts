import { describe, expect, it } from "vitest";
import { createLight, defaultLightSettings } from "$lib/lighting/light";
import {
  createLayerGroup,
  createLightingLayer,
  createMap,
  createStructureLayer,
  type LightingLayer,
  type MapDocument,
  type StructureLayer,
} from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { rectangleShape } from "$lib/shapes/shapes";
import { createRoom, createStructure } from "$lib/structures/structures";
import { addVariant, removeVariant, renameVariant, showVariant } from "./variants";

function tavern() {
  const map = createMap("Tavern", 4, 3, 100);
  const lighting = createLightingLayer("Lighting");
  lighting.lights = [createLight(defaultLightSettings(), { x: 100, y: 100 }, { x: 200, y: 100 })];
  const room = createRoom(rectangleShape({ x: 0, y: 0 }, { x: 200, y: 100 }), null);
  const structure = createStructure(room, null, null, null);
  structure.doors = [{ id: "back", x1: 50, y1: 0, x2: 150, y2: 0, open: false, secret: false, locked: false }];
  map.layers.push(lighting, { ...createStructureLayer("Buildings"), structures: [structure] });
  const front = { id: "front", x1: 0, y1: 300, x2: 100, y2: 300, open: false, blocksLight: true };
  map.doors = [{ ...front, secret: false, locked: false }];
  return new Editor(map);
}

const lightingOf = (map: MapDocument) => map.layers[1] as LightingLayer;
const backDoor = (map: MapDocument) => (map.layers[2] as StructureLayer).structures[0].doors[0];

// Night: the ground hidden, the light off, a dark blue ambient at half strength, and both doors open.
function makeNight(map: MapDocument) {
  map.layers[0].visible = false;
  lightingOf(map).lights[0].on = false;
  Object.assign(lightingOf(map), { ambient: "#101830", opacity: 0.5 });
  map.doors[0].open = true;
  const layer = map.layers[2] as StructureLayer;
  layer.structures = layer.structures.map((s) => ({ ...s, doors: s.doors.map((d) => ({ ...d, open: true })) }));
}

function shows(map: MapDocument) {
  const lighting = lightingOf(map);
  return {
    ground: map.layers[0].visible,
    light: lighting.lights[0].on,
    ambient: lighting.ambient,
    opacity: lighting.opacity,
    doors: [map.doors[0].open, backDoor(map).open],
  };
}

const base = { ground: true, light: true, ambient: "#808080", opacity: 1, doors: [false, false] };
const night = { ground: false, light: false, ambient: "#101830", opacity: 0.5, doors: [true, true] };

describe("variants", () => {
  it("adds a variant that shows from then on, keeping changes made while it shows", () => {
    const editor = tavern();
    editor.run(addVariant("Night"));
    makeNight(editor.map);

    editor.run(showVariant(editor.map.variants[0].id));
    expect(shows(editor.map)).toEqual(base);

    editor.run(showVariant(editor.map.variants[1].id));
    expect(shows(editor.map)).toEqual(night);
    expect(editor.map.shownVariant).toBe(editor.map.variants[1].id);
  });

  it("keeps whether each layer group shows", () => {
    const editor = tavern();
    const group = createLayerGroup("Upstairs");
    editor.map.groups.push(group);
    editor.map.layers[2].group = group.id;
    editor.run(addVariant("Ground floor only"));
    group.visible = false;

    editor.run(showVariant(editor.map.variants[0].id));
    expect(group.visible).toBe(true);

    editor.run(showVariant(editor.map.variants[1].id));
    expect(group.visible).toBe(false);
  });

  it("puts back what showed when a switch is undone", () => {
    const editor = tavern();
    editor.run(addVariant("Night"));
    makeNight(editor.map);
    editor.run(showVariant(editor.map.variants[0].id));

    editor.undo();

    expect(shows(editor.map)).toEqual(night);
    expect(editor.map.shownVariant).toBe(editor.map.variants[1].id);
  });

  it("shares geometry, so a door added in one variant is there in every other", () => {
    const editor = tavern();
    editor.run(addVariant("Night"));
    editor.map.doors.push({ ...editor.map.doors[0], id: "cellar", open: true });

    editor.run(showVariant(editor.map.variants[0].id));

    expect(editor.map.doors.map((d) => [d.id, d.open])).toEqual([["front", false], ["cellar", true]]);
  });

  it("goes back to the base map when the variant that shows is removed", () => {
    const editor = tavern();
    editor.run(addVariant("Night"));
    makeNight(editor.map);

    editor.run(removeVariant(editor.map.variants[1].id));

    expect(editor.map.variants.map((v) => v.name)).toEqual(["Base"]);
    expect(shows(editor.map)).toEqual(base);
  });

  it("renames a variant", () => {
    const editor = tavern();
    editor.run(addVariant("Night"));

    editor.run(renameVariant(editor.map.variants[1].id, "Midnight"));

    expect(editor.map.variants.map((v) => v.name)).toEqual(["Base", "Midnight"]);
  });
});
