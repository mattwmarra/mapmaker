import { describe, expect, it } from "vitest";
import type { CanvasContext } from "$lib/canvas/tool";
import { createFloorLayer, createMap, floorLayer, type FloorArea } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { rectangleShape, shapeBounds } from "$lib/shapes/shapes";
import { floorEditable } from "./floorEditable";

const canvas = { zoom: () => 1 } as CanvasContext;

// An area of one or more squares of the pattern, each given by its top left corner, on a map of 100 pixel squares.
function area(id: string, pattern: string, ...corners: [number, number][]): FloorArea {
  const shape = corners.flatMap(([x, y]) => rectangleShape({ x, y }, { x: x + 100, y: y + 100 }));
  return { id, pattern, scale: 1, shape };
}

function floored(...areas: FloorArea[]) {
  const map = createMap("Crypt", 10, 10, 100);
  const layer = createFloorLayer("Textures");
  layer.areas = areas;
  map.layers.push(layer);
  const editor = new Editor(map);
  const areasNow = () => floorLayer(editor.map, layer.id).areas;
  return { editor, floor: floorEditable(editor, layer.id), areas: areasNow };
}

describe("floorEditable", () => {
  it("picks the patch under the point by its area and place in it", () => {
    const { floor } = floored(area("stone", "stone.png", [0, 0], [300, 0]));

    expect(floor.itemAt({ x: 350, y: 50 }, canvas)).toBe("stone:1");
    expect(floor.itemAt({ x: 550, y: 50 }, canvas)).toBeNull();
  });

  it("moves one patch out of its area, leaving the rest", () => {
    const { editor, floor, areas } = floored(area("stone", "stone.png", [0, 0], [300, 0]));

    const moved = floor.grab(["stone:0"])({ kind: "move", offset: { x: 0, y: 500 } })!;
    editor.run(moved.command);

    expect(areas()).toHaveLength(1);
    expect(areas()[0].shape.map((p) => shapeBounds([p]).minY).sort()).toEqual([0, 500]);
    expect(moved.ids).toEqual([`stone:${areas()[0].shape.findIndex((p) => shapeBounds([p]).minY === 500)}`]);
  });

  it("replaces the texture a patch lands on and joins the patch to its own texture", () => {
    const { editor, floor, areas } = floored(area("stone", "stone.png", [0, 0], [200, 0]), area("grass", "grass.png", [300, 0]));

    const moved = floor.grab(["stone:0"])({ kind: "move", offset: { x: 300, y: 0 } })!;
    editor.run(moved.command);

    expect(areas().map((a) => a.pattern)).toEqual(["stone.png"]);
    expect(shapeBounds(areas()[0].shape)).toEqual({ minX: 200, minY: 0, maxX: 400, maxY: 100 });
    expect(moved.ids).toEqual(["stone:0"]);
  });

  it("removes the patches asked for and drops an area left empty", () => {
    const { editor, floor, areas } = floored(area("stone", "stone.png", [0, 0]), area("grass", "grass.png", [300, 0]));

    editor.run(floor.remove(["stone:0"]));

    expect(areas().map((a) => a.id)).toEqual(["grass"]);
  });

  it("pastes a copy at the offset, into the area of its texture", () => {
    const { editor, floor, areas } = floored(area("stone", "stone.png", [0, 0]));

    const pasted = floor.paste(floor.copy(["stone:0"]), { x: 500, y: 500 });
    editor.run(pasted.command);

    expect(areas()[0].shape).toHaveLength(2);
    expect(pasted.ids).toEqual(["stone:1"]);
  });
});
