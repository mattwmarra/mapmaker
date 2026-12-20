import { Container, Texture } from "pixi.js";
import { describe, expect, it } from "vitest";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import { QUARTER_TURN, ROTATION_SNAP } from "$lib/edit/transform";
import { withNextStampGizmo } from "./nextStampGizmo";
import { Orientation } from "./orientation";

// A 1 px texture at 100 times its size, so the stamp is 100 px square around 500, 500, and its knob sits 28 px above.
const KNOB = { x: 500, y: 422 };

function heldStamp() {
  const presses: unknown[] = [];
  const edit: CanvasTool = {
    attach() {},
    detach() {},
    down: (point) => presses.push(point),
    move() {},
    up() {},
    leave() {},
    viewChanged() {},
  };
  const orientation = new Orientation();
  const tool = withNextStampGizmo(edit, { texture: Texture.WHITE, at: { x: 500, y: 500 }, naturalScale: 100 }, orientation);
  tool.attach({ overlay: new Container(), zoom: () => 1, setCursor() {} } as unknown as CanvasContext);
  return { tool, orientation, presses };
}

const keys = (shiftKey = false) => ({ shiftKey, altKey: false }) as PointerEvent;

describe("the next stamp while Ctrl is held", () => {
  it("turns by the angle its knob is dragged around it", () => {
    const { tool, orientation } = heldStamp();
    tool.down(KNOB, keys());
    tool.move({ x: 600, y: 500 }, keys());
    tool.up();
    expect(orientation.rotation).toBeCloseTo(QUARTER_TURN);
  });

  it("turns in 15° steps with Shift", () => {
    const { tool, orientation } = heldStamp();
    tool.down(KNOB, keys());
    tool.move({ x: 528, y: 422 }, keys(true));
    expect(orientation.rotation).toBeCloseTo(ROTATION_SNAP);
  });

  it("grows by how far its corner is dragged from its middle", () => {
    const { tool, orientation } = heldStamp();
    tool.down({ x: 550, y: 550 }, keys());
    tool.move({ x: 600, y: 600 }, keys());
    tool.up();
    expect(orientation.scale).toBe(2);
  });

  it("leaves a press away from the knob to the Edit tool", () => {
    const { tool, orientation, presses } = heldStamp();
    tool.down({ x: 100, y: 100 }, keys());
    expect(presses).toEqual([{ x: 100, y: 100 }]);
    expect(orientation.rotation).toBe(0);
  });
});
