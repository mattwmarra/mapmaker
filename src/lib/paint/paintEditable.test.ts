import { describe, expect, it } from "vitest";
import type { CanvasContext } from "$lib/canvas/tool";
import { createMap, createPaintLayer, paintLayer, type PaintMark } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { rectangleShape, shapeBounds } from "$lib/shapes/shapes";
import { paintEditable } from "./paintEditable";

const canvas = { zoom: () => 1 } as CanvasContext;

function mark(id: string, from: number, to: number, pattern: PaintMark["pattern"] = { asset: "moss.png", scale: 1 }): PaintMark {
  return { id, pattern, shape: rectangleShape({ x: from, y: from }, { x: to, y: to }), softness: 10, opacity: 1 };
}

// A paint layer on a map of 100 pixel squares, holding the marks given, bottom first.
function painted(...marks: PaintMark[]) {
  const map = createMap("Crypt", 10, 10, 100);
  const layer = createPaintLayer("Paint");
  layer.marks = marks;
  map.layers.push(layer);
  const editor = new Editor(map);
  const marksNow = () => paintLayer(editor.map, layer.id).marks;
  return { editor, paint: paintEditable(editor, layer.id), marks: marksNow };
}

describe("paintEditable", () => {
  it("picks the topmost mark under the point, erasers included", () => {
    const { paint } = painted(mark("moss", 0, 300), mark("eraser", 100, 200, null));

    expect(paint.itemAt({ x: 150, y: 150 }, canvas)).toBe("eraser");
    expect(paint.itemAt({ x: 50, y: 50 }, canvas)).toBe("moss");
    expect(paint.itemAt({ x: 500, y: 500 }, canvas)).toBeNull();
  });

  it("moves a mark's shape and keeps its soft edge", () => {
    const { editor, paint, marks } = painted(mark("moss", 0, 100));

    editor.run(paint.grab(["moss"])({ kind: "move", offset: { x: 200, y: 0 } })!.command);

    expect(shapeBounds(marks()[0].shape)).toEqual({ minX: 200, minY: 0, maxX: 300, maxY: 100 });
    expect(marks()[0].softness).toBe(10);
  });

  it("widens the soft edge as it scales a mark", () => {
    const { editor, paint, marks } = painted(mark("moss", 0, 100));

    editor.run(paint.grab(["moss"])({ kind: "scale", center: { x: 0, y: 0 }, factor: 2 })!.command);

    expect(shapeBounds(marks()[0].shape)).toEqual({ minX: 0, minY: 0, maxX: 200, maxY: 200 });
    expect(marks()[0].softness).toBe(20);
  });

  it("lands a whole drag as one undo step", () => {
    const { editor, paint, marks } = painted(mark("moss", 0, 100));
    const grab = paint.grab(["moss"]);

    editor.preview(grab({ kind: "move", offset: { x: 100, y: 0 } })!.command);
    editor.preview(grab({ kind: "move", offset: { x: 200, y: 0 } })!.command);
    editor.commitPreview();
    editor.undo();

    expect(shapeBounds(marks()[0].shape).minX).toBe(0);
    expect(editor.canUndo).toBe(false);
  });

  it("removes the marks asked for", () => {
    const { editor, paint, marks } = painted(mark("moss", 0, 100), mark("sand", 200, 300));

    editor.run(paint.remove(["moss"]));

    expect(marks().map((m) => m.id)).toEqual(["sand"]);
  });

  it("pastes copies under new ids at the offset, on top of the rest", () => {
    const { editor, paint, marks } = painted(mark("moss", 0, 100), mark("sand", 200, 300));

    const pasted = paint.paste(paint.copy(["moss"]), { x: 400, y: 400 });
    editor.run(pasted.command);

    expect(marks()).toHaveLength(3);
    expect(pasted.ids).toEqual([marks()[2].id]);
    expect(pasted.ids[0]).not.toBe("moss");
    expect(shapeBounds(marks()[2].shape)).toEqual({ minX: 400, minY: 400, maxX: 500, maxY: 500 });
  });
});
