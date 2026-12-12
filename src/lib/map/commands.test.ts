import { describe, expect, it } from "vitest";
import {
  addLayer,
  addStamps,
  moveLayer,
  removeLayer,
  removeStamps,
  setCellSize,
  updateGrid,
  updateLayer,
  updateStamps,
  type Command,
} from "./commands";
import { createLayer, createMap, newId, type MapDocument } from "./document";

function stamp(x: number) {
  return { id: newId(), asset: "tree.png", x, y: 0, rotation: 0, scale: 1, flipX: false, tint: "#ffffff", opacity: 1 };
}

function mapWithStamps() {
  const map = createMap("Test", 10, 10);
  map.layers.push(createLayer("Props"));
  map.layers[0].stamps = [stamp(1), stamp(2), stamp(3), stamp(4)];
  return map;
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
    const map = mapWithStamps();
    const ground = map.layers[0];
    const [, second, , fourth] = ground.stamps;

    expectRevertRestores(map, addLayer(createLayer("Lights"), 1));
    expectRevertRestores(map, removeLayer(0));
    expectRevertRestores(map, moveLayer(0, 1));
    expectRevertRestores(map, updateLayer(ground.id, { blendMode: "multiply", opacity: 0.5 }));
    expectRevertRestores(map, addStamps(ground.id, [stamp(9)]));
    expectRevertRestores(map, removeStamps(ground.id, [second.id, fourth.id]));
    expectRevertRestores(map, updateStamps(ground.id, new Map([[second.id, { x: 50, tint: "#ff0000" }]])));
    expectRevertRestores(map, updateGrid({ style: "dotted", color: "#ffffff" }));
    expectRevertRestores(map, setCellSize(128));
  });

  it("restores removed stamps to their original stacking order", () => {
    const map = mapWithStamps();
    const ground = map.layers[0];
    const order = ground.stamps.map((s) => s.id);
    const command = removeStamps(ground.id, [order[0], order[2]]);

    command.apply(map);
    expect(ground.stamps.map((s) => s.id)).toEqual([order[1], order[3]]);
    command.revert(map);
    expect(ground.stamps.map((s) => s.id)).toEqual(order);
  });

  it("throws when the layer no longer exists", () => {
    const map = mapWithStamps();

    expect(() => updateLayer("missing", { name: "x" }).apply(map)).toThrow("No layer with id missing");
  });
});
