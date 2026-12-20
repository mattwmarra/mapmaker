import { describe, expect, it } from "vitest";
import { editableFor } from "$lib/edit/editTarget";
import { createLayerGroup, createMap, createPaintLayer, createStampLayer, type MapDocument } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { rectangleShape, shapeBounds } from "$lib/shapes/shapes";
import { createStamp } from "$lib/stamps/stamp";
import { movedGroup } from "./groupMove";

// A group of props over a patch of paint with a mask, and a prop outside the group.
function camp() {
  const map = createMap("Camp", 10, 10, 100);
  const group = createLayerGroup("Camp");
  const square = rectangleShape({ x: 100, y: 100 }, { x: 300, y: 300 });
  const paint = { ...createPaintLayer("Ground"), group: group.id };
  paint.marks = [{ id: "dirt", pattern: { asset: "dirt.png", scale: 1 }, shape: square, softness: 10, opacity: 1 }];
  paint.mask = { on: true, shows: true, strokes: [{ id: "cut", shape: square, hides: true, softness: 0, opacity: 1 }] };
  const props = { ...createStampLayer("Props", 100), group: group.id, stamps: [createStamp("tent.png", { x: 200, y: 200 }, 1)] };
  const outside = { ...createStampLayer("Trees", 100), stamps: [createStamp("tree.png", { x: 800, y: 800 }, 1)] };
  map.layers = [paint, props, outside];
  map.groups = [group];
  return { editor: new Editor(map), groupId: group.id };
}

function where(map: MapDocument) {
  const [paint, props, outside] = map.layers;
  if (paint.kind !== "paint" || props.kind !== "stamps" || outside.kind !== "stamps") throw new Error("Layers out of order");
  return {
    dirt: shapeBounds(paint.marks[0].shape).minX,
    cut: shapeBounds(paint.mask!.strokes[0].shape).minX,
    tent: props.stamps[0].x,
    tree: outside.stamps[0].x,
  };
}

describe("movedGroup", () => {
  it("moves everything on the group's layers, masks included, as one undo step", () => {
    const { editor, groupId } = camp();
    const editableOf = (id: string) => editableFor(editor, id, () => {});

    editor.run(movedGroup(editor.map, groupId, { x: 100, y: 0 }, editableOf)!);
    expect(where(editor.map)).toEqual({ dirt: 200, cut: 200, tent: 300, tree: 800 });

    editor.undo();
    expect(where(editor.map)).toEqual({ dirt: 100, cut: 100, tent: 200, tree: 800 });
  });
});
