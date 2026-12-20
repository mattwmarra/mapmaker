import { describe, expect, it } from "vitest";
import type { CanvasTool } from "$lib/canvas/tool";
import { promptOnEmptyClick } from "./pickPrompt";

const idle: CanvasTool = {
  attach() {},
  detach() {},
  down() {},
  move() {},
  up() {},
  leave() {},
  viewChanged() {},
};

const press = (x: number, y: number, button = 0) => ({ clientX: x, clientY: y, button }) as PointerEvent;

function clickWith(selected: boolean, moveTo = { x: 10, y: 10 }, button = 0) {
  const asked: unknown[] = [];
  const tool = promptOnEmptyClick(idle, () => !selected, (point) => asked.push(point));
  tool.down({ x: 1, y: 1 }, press(10, 10, button));
  tool.move({ x: 2, y: 2 }, press(moveTo.x, moveTo.y, button));
  tool.up();
  return asked;
}

describe("promptOnEmptyClick", () => {
  it("asks for an asset when a click leaves nothing selected", () => {
    expect(clickWith(false)).toEqual([{ x: 1, y: 1 }]);
  });

  it("lets a click that selects a stamp go without asking", () => {
    expect(clickWith(true)).toEqual([]);
  });

  it("leaves a drag to the tool, for box selecting", () => {
    expect(clickWith(false, { x: 40, y: 30 })).toEqual([]);
  });

  it("ignores buttons other than the left", () => {
    expect(clickWith(false, { x: 10, y: 10 }, 1)).toEqual([]);
  });
});
