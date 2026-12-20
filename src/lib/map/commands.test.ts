import { describe, expect, it } from "vitest";
import { rectangleShape } from "$lib/shapes/shapes";
import {
  addDoors,
  addLayer,
  addLights,
  addStamps,
  addWalls,
  moveLayer,
  removeDoors,
  removeLayer,
  removeLights,
  removeStamps,
  removeWalls,
  restackStamps,
  setAmbient,
  setCellSize,
  setPaths,
  setWaterBodies,
  updateDoors,
  updateDropShadow,
  updateGrid,
  updateLayer,
  updateLights,
  updateStamps,
  updateWalls,
  type Command,
} from "./commands";
import {
  createLightingLayer,
  createMap,
  createPathLayer,
  createStampLayer,
  createWaterLayer,
  newId,
  pathLayer,
  waterLayer,
  type Light,
  type MapDocument,
  type StampLayer,
} from "./document";
import { Editor } from "./editor";

function stamp(x: number) {
  return { id: newId(), asset: "tree.png", x, y: 0, rotation: 0, scale: 1, flipX: false, tint: "#ffffff", opacity: 1, blocksLight: false, dropShadow: true };
}

function light(x: number): Light {
  const fields = { shape: "circle", shadow: false, color: "#ffcc88", intensity: 1, softness: 0.5, width: 0, spread: 45, global: false } as const;
  return { id: newId(), ...fields, flicker: 0, pulse: 0, on: true, x1: x, y1: 0, x2: x + 100, y2: 0, points: [], stamp: null };
}

function mapWithStamps() {
  const map = createMap("Test", 10, 10);
  const lighting = createLightingLayer("Lighting");
  lighting.lights = [light(1), light(2), light(3)];
  map.layers.push(createStampLayer("Props", 256), lighting);
  map.walls = [{ id: newId(), points: [{ x: 0, y: 0 }, { x: 256, y: 0 }], blocksLight: true }];
  map.doors = [{ id: newId(), x1: 256, y1: 0, x2: 512, y2: 0, open: false, blocksLight: true, secret: false, locked: false }];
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

    expectRevertRestores(map, addLayer(createStampLayer("Rugs", 256), 1));
    expectRevertRestores(map, removeLayer(0));
    expectRevertRestores(map, moveLayer(0, 1));
    expectRevertRestores(map, updateLayer(ground.id, { blendMode: "multiply", opacity: 0.5 }));
    expectRevertRestores(map, addStamps(ground.id, [stamp(9)]));
    expectRevertRestores(map, removeStamps(ground.id, [second.id, fourth.id]));
    expectRevertRestores(map, updateStamps(ground.id, new Map([[second.id, { x: 50, tint: "#ff0000" }]])));
    expectRevertRestores(map, updateGrid({ style: "dotted", color: "#ffffff" }));
    expectRevertRestores(map, setCellSize(128));
    expectRevertRestores(map, setAmbient(lighting.id, "#000000"));
    expectRevertRestores(map, updateDropShadow(ground.id, { on: true, angle: 135 }));
    expectRevertRestores(map, addLights(lighting.id, [light(9)]));
    expectRevertRestores(map, removeLights(lighting.id, [firstLight.id]));
    expectRevertRestores(map, updateLights(lighting.id, new Map([[secondLight.id, { shape: "cone", x2: 400 }]])));
    expectRevertRestores(map, updateLights(lighting.id, new Map([[firstLight.id, { flicker: 0.8, pulse: 0.3 }]])));
    const [wall] = map.walls;
    const [door] = map.doors;
    expectRevertRestores(map, addWalls([{ id: newId(), points: [{ x: 0, y: 0 }, { x: 0, y: 256 }], blocksLight: false }]));
    expectRevertRestores(map, removeWalls([wall.id]));
    expectRevertRestores(map, updateWalls(new Map([[wall.id, { points: [{ x: 1, y: 1 }, { x: 2, y: 2 }] }]])));
    expectRevertRestores(map, addDoors([{ ...door, id: newId() }]));
    expectRevertRestores(map, removeDoors([door.id]));
    expectRevertRestores(map, updateDoors(new Map([[door.id, { open: true }]])));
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

  it("brings stamps to the front and sends them to the back in their own order", () => {
    const { map, ground } = mapWithStamps();
    const [a, b, c, d] = ground.stamps.map((s) => s.id);

    restackStamps(ground.id, [c, a], true).apply(map);
    expect(ground.stamps.map((s) => s.id)).toEqual([b, d, a, c]);
    restackStamps(ground.id, [d, c], false).apply(map);
    expect(ground.stamps.map((s) => s.id)).toEqual([d, c, b, a]);
  });

  it("keeps every stamp when undoing an add of none", () => {
    const { map, ground } = mapWithStamps();
    const command = addStamps(ground.id, []);

    command.apply(map);
    command.revert(map);

    expect(ground.stamps).toHaveLength(4);
  });

  it("puts restacked stamps back where they were on undo", () => {
    const { map, ground } = mapWithStamps();

    expectRevertRestores(map, restackStamps(ground.id, [ground.stamps[0].id], true));
  });

  it("turns a layer's drop shadow on with its settings, and off again on undo", () => {
    const { map, ground } = mapWithStamps();
    const before = { ...ground.dropShadow };
    const command = updateDropShadow(ground.id, { on: true, distance: 40 });

    command.apply(map);
    expect(ground.dropShadow).toEqual({ ...before, on: true, distance: 40 });
    command.revert(map);
    expect(ground.dropShadow).toEqual(before);
    command.apply(map);
    expect(ground.dropShadow).toEqual({ ...before, on: true, distance: 40 });
  });

  it("undoes and redoes water drawn on a water layer", () => {
    const map = createMap("Test", 10, 10);
    const lake = createWaterLayer("Lake");
    map.layers.push(lake);
    const editor = new Editor(map);
    const shape = rectangleShape({ x: 0, y: 0 }, { x: 512, y: 512 });
    const pond = { id: newId(), shape, deep: "#1d4a52", shallow: "#5b9a8b", shore: 256, foam: true, ripples: true, terrain: null, pattern: null };

    editor.run(setWaterBodies(lake.id, [pond]));
    expect(waterLayer(editor.map, lake.id).bodies).toEqual([pond]);
    editor.undo();
    expect(waterLayer(editor.map, lake.id).bodies).toEqual([]);
    editor.redo();
    expect(waterLayer(editor.map, lake.id).bodies).toEqual([pond]);
  });

  it("undoes and redoes a path laid on a path layer", () => {
    const map = createMap("Test", 10, 10);
    const roads = createPathLayer("Roads");
    map.layers.push(roads);
    const editor = new Editor(map);
    const points = [{ x: 0, y: 0 }, { x: 256, y: 0 }];
    const path = { id: newId(), asset: "road.png", points, width: 64, smooth: true, closed: false, fadeEnds: true, blocksLight: false };

    editor.run(setPaths(roads.id, [path]));
    expect(pathLayer(editor.map, roads.id).paths).toEqual([path]);
    editor.undo();
    expect(pathLayer(editor.map, roads.id).paths).toEqual([]);
    editor.redo();
    expect(pathLayer(editor.map, roads.id).paths).toEqual([path]);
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
