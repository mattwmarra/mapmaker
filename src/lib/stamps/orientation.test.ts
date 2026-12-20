import { describe, expect, it } from "vitest";
import { QUARTER_TURN, ROTATION_SNAP } from "$lib/edit/transform";
import { Orientation } from "./orientation";

describe("Orientation", () => {
  it("comes back to unturned after four quarter turns", () => {
    const orientation = new Orientation();

    for (let i = 0; i < 4; i++) orientation.turn(QUARTER_TURN);

    expect(orientation.rotation).toBeCloseTo(0);
  });

  it("stays on exact 15 degree steps over many small turns", () => {
    const orientation = new Orientation();

    for (let i = 0; i < 7; i++) orientation.turn(ROTATION_SNAP);

    expect(orientation.rotation).toBe(7 * ROTATION_SNAP);
  });

  it("sizes in whole percents within the Scale field's range", () => {
    const orientation = new Orientation();

    orientation.resize(1.234);
    expect(orientation.scale).toBe(1.23);
    orientation.resize(0.01);
    expect(orientation.scale).toBe(0.05);
    orientation.resize(40);
    expect(orientation.scale).toBe(10);
  });

  it("reverses the turn when flipping, so the preview mirrors", () => {
    const orientation = new Orientation();
    orientation.turn(QUARTER_TURN);

    orientation.flip();

    expect(orientation.flipX).toBe(true);
    expect(orientation.rotation).toBeCloseTo(-QUARTER_TURN);
  });

  it("tells listeners about every change", () => {
    const orientation = new Orientation();
    let heard = 0;
    orientation.subscribe(() => heard++);

    orientation.turn(QUARTER_TURN);
    orientation.flip();

    expect(heard).toBe(3);
  });
});
