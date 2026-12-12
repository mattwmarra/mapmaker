import { describe, expect, it } from "vitest";
import {
  addLayer,
  addLights,
  addStamps,
  moveLayer,
  removeLayer,
  removeLights,
  removeStamps,
  setAmbient,
  setCellSize,
  updateGrid,
  updateLayer,
  updateLights,
  updateStamps,
  type Command,
} from "./commands";
import {
  createLightingLayer,
  createMap,
  createStampLayer,
  newId,
  type Light,
  type MapDocument,
  type StampLayer,
} from "./document";

function stamp(x: number) {
  return { id: newId(), asset: "tree.png", x, y: 0, rotation: 0, scale: 1, flipX: false, tint: "#ffffff", opacity: 1 };
}

function light(x: number): Light {
  const fields = { shape: "circle", shadow: false, color: "#ffcc88", intensity: 1, softness: 0.5, width: 0, spread: 45 } as const;
  return { id: newId(), ...fields, x1: x, y1: 0, x2: x + 100, y2: 0 };
}

function mapWithStamps() {
  const map = createMap("Test", 10, 10);
  const lighting = createLightingLayer("Lighting");
  lighting.lights = [light(1), light(2), light(3)];
  map.layers.push(createStampLayer("Props"), lighting);
  const ground = map.layers[0] as StampLayer;
  ground.stamps = [stamp(1), stamp(2), stamp(3), stamp(4)];
  return { map, ground, lighting };
}

function expectRevertRestores(map: MapDocument, command: Command) {
  const before = structuredClone(map);
  command.apply(map);
  expect(map).not.toEqual(before);
  command.revert(map);
  expect(map).toEqual(before);
}

describe("commands", () => {
  it("revert undoes each command exactly", () => {
    const { map, ground, lighting } = mapWithStamps();
    const [, second, , fourth] = ground.stamps;
    const [firstLight, secondLight] = lighting.lights;

    expectRevertRestores(map, addLayer(createStampLayer("Rugs"), 1));
    expectRevertRestores(map, removeLayer(0));
    expectRevertRestores(map, moveLayer(0, 1));
    expectRevertRestores(map, updateLayer(ground.id, { blendMode: "multiply", opacity: 0.5 }));
    expectRevertRestores(map, addStamps(ground.id, [stamp(9)]));
    expectRevertRestores(map, removeStamps(ground.id, [second.id, fourth.id]));
    expectRevertRestores(map, updateStamps(ground.id, new Map([[second.id, { x: 50, tint: "#ff0000" }]])));
    expectRevertRestores(map, updateGrid({ style: "dotted", color: "#ffffff" }));
    expectRevertRestores(map, setCellSize(128));
    expectRevertRestores(map, setAmbient(lighting.id, "#000000"));
    expectRevertRestores(map, addLights(lighting.id, [light(9)]));
    expectRevertRestores(map, removeLights(lighting.id, [firstLight.id]));
    expectRevertRestores(map, updateLights(lighting.id, new Map([[secondLight.id, { shape: "cone", x2: 400 }]])));
  });

  it("restores removed stamps to their original stacking order", () => {
    const { map, ground } = mapWithStamps();
    const order = ground.stamps.map((s) => s.id);
    const command = removeStamps(ground.id, [order[0], order[2]]);

    command.apply(map);
    expect(ground.stamps.map((s) => s.id)).toEqual([order[1], order[3]]);
    command.revert(map);
    expect(ground.stamps.map((s) => s.id)).toEqual(order);
  });

  it("throws when the layer no longer exists", () => {
    const { map } = mapWithStamps();

    expect(() => updateLayer("missing", { name: "x" }).apply(map)).toThrow("No layer with id missing");
  });

  it("refuses to add lights to a stamp layer", () => {
    const { map, ground } = mapWithStamps();

    expect(() => addLights(ground.id, [light(1)]).apply(map)).toThrow(`No lighting layer with id ${ground.id}`);
  });
});
