import { describe, expect, it } from "vitest";
import type { CanvasContext } from "$lib/canvas/tool";
import { createMap, createWaterLayer, waterLayer, type WaterBody } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import type { MenuEntry, MenuItem } from "$lib/ui/menu";
import { rectangleShape, shapeBounds } from "$lib/shapes/shapes";
import { waterEditable } from "./waterEditable";

const canvas = { zoom: () => 1 } as CanvasContext;

const entry = (entries: MenuEntry[], label: string) =>
  entries.find((e): e is MenuItem => e !== "separator" && e.label === label)!;

// A body of water a square of the given size, with its top left corner given.
function body(id: string, x: number, y: number, size: number): WaterBody {
  const shape = rectangleShape({ x, y }, { x: x + size, y: y + size });
  return { id, shape, deep: "#1d4a52", shallow: "#5b9a8b", shore: 50, foam: true, ripples: false, terrain: null, pattern: null };
}

// A water layer on a map of 100 pixel squares, holding the bodies given, bottom first.
function flooded(...bodies: WaterBody[]) {
  const map = createMap("Marsh", 10, 10, 100);
  const layer = createWaterLayer("Water");
  layer.bodies = bodies;
  map.layers.push(layer);
  const editor = new Editor(map);
  const bodiesNow = () => waterLayer(editor.map, layer.id).bodies;
  return { editor, water: waterEditable(editor, layer.id), bodies: bodiesNow };
}

describe("waterEditable", () => {
  it("picks the topmost body under the point", () => {
    const { water } = flooded(body("lake", 0, 0, 400), body("pool", 100, 100, 100));

    expect(water.itemAt({ x: 150, y: 150 }, canvas)).toBe("pool");
    expect(water.itemAt({ x: 50, y: 50 }, canvas)).toBe("lake");
    expect(water.itemAt({ x: 500, y: 500 }, canvas)).toBeNull();
  });

  it("moves a body", () => {
    const { editor, water, bodies } = flooded(body("pool", 0, 0, 100));

    editor.run(water.grab(["pool"])({ kind: "move", offset: { x: 50, y: 20 } })!.command);

    expect(shapeBounds(bodies()[0].shape)).toEqual({ minX: 50, minY: 20, maxX: 150, maxY: 120 });
  });

  it("widens a body's shore as it scales it", () => {
    const { editor, water, bodies } = flooded(body("pool", 0, 0, 100));

    editor.run(water.grab(["pool"])({ kind: "scale", center: { x: 0, y: 0 }, factor: 2 })!.command);

    expect(shapeBounds(bodies()[0].shape)).toEqual({ minX: 0, minY: 0, maxX: 200, maxY: 200 });
    expect(bodies()[0].shore).toBe(100);
  });

  it("turns a body about the center given", () => {
    const { editor, water, bodies } = flooded(body("pool", 0, 0, 100));

    editor.run(water.grab(["pool"])({ kind: "rotate", center: { x: 0, y: 0 }, angle: Math.PI / 2 })!.command);

    const { minX, maxY } = shapeBounds(bodies()[0].shape);
    expect(minX).toBeCloseTo(-100);
    expect(maxY).toBeCloseTo(100);
  });

  it("flips a body across its own middle", () => {
    const wedge: WaterBody = { ...body("wedge", 0, 0, 100), shape: [[[[0, 0], [100, 0], [0, 100], [0, 0]]]] };
    const { editor, water, bodies } = flooded(wedge, body("lake", 300, 0, 100));

    editor.run(water.grab(["wedge"])({ kind: "flip" })!.command);

    expect(bodies()[0].shape[0][0]).toEqual([[100, 0], [0, 0], [100, 100], [100, 0]]);
    expect(shapeBounds(bodies()[1].shape)).toEqual({ minX: 300, minY: 0, maxX: 400, maxY: 100 });
  });

  it("duplicates a body as a new one where it is pasted", () => {
    const { editor, water, bodies } = flooded(body("pool", 0, 0, 100));

    const copied = water.copy(["pool"]);
    const pasted = water.paste(copied, { x: 200, y: 0 });
    editor.run(pasted.command);

    expect(bodies()).toHaveLength(2);
    expect(pasted.ids).not.toContain("pool");
    expect(shapeBounds(bodies()[1].shape)).toEqual({ minX: 200, minY: 0, maxX: 300, maxY: 100 });
  });

  it("deletes a body and puts it back on undo", () => {
    const { editor, water, bodies } = flooded(body("pool", 0, 0, 100), body("lake", 300, 0, 100));

    editor.run(water.remove(["pool"]));
    expect(bodies().map((b) => b.id)).toEqual(["lake"]);
    editor.undo();
    expect(bodies().map((b) => b.id)).toEqual(["pool", "lake"]);
  });

  it("turns foam off across the selection from the menu", () => {
    const { water, bodies } = flooded(body("pool", 0, 0, 100), body("lake", 300, 0, 100));

    entry(water.menu!(["pool", "lake"]), "Foam").action();

    expect(bodies().map((b) => b.foam)).toEqual([false, false]);
  });
});
