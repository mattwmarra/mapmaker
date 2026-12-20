import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";
import type { CanvasContext } from "$lib/canvas/tool";
import { createMap } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { Brush } from "./brush";
import { createBrushTool } from "./brushTool";

// A brush of 2 squares on 100 px squares, at a zoom of 0.5, so 50 screen pixels make a square.
function softBrush() {
  const brush = new Brush();
  const settings = { softness: 1 };
  const painter = { spacing: () => 1, begin() {}, dab() {}, end() {} };
  const tool = createBrushTool(new Editor(createMap("Field", 10, 10, 100)), brush, painter, false, undefined, settings);
  tool.attach({ overlay: new Container(), zoom: () => 0.5, setCursor() {} } as unknown as CanvasContext);
  tool.move({ x: 500, y: 500 }, {} as PointerEvent);
  tool.brushDrag!.begin();
  return { brush, settings, drag: tool.brushDrag!.drag };
}

describe("Alt+right-drag on a brush", () => {
  it("grows the brush by the distance dragged across, and shrinks it dragging back", () => {
    const { brush, drag } = softBrush();
    drag(100, 0);
    expect(brush.squares).toBe(4);
    drag(-50, 0);
    expect(brush.squares).toBe(1);
  });

  it("softens the brush dragging up and hardens it down to no softness", () => {
    const { settings, drag } = softBrush();
    drag(0, -75);
    expect(settings.softness).toBe(2.5);
    drag(0, 200);
    expect(settings.softness).toBe(0);
  });
});
