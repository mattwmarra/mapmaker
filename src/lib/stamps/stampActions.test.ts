import { describe, expect, it } from "vitest";
import { QUARTER_TURN, ROTATION_SNAP } from "$lib/edit/transform";
import { Orientation } from "./orientation";
import { stampActions } from "./stampActions";

function placing() {
  const orientation = new Orientation();
  const actions = stampActions(orientation);
  const run = (id: string) => actions.find((a) => a.id === id)?.run();
  return { orientation, run };
}

describe("stamp actions", () => {
  it("turns the next stamp a quarter, back again and by 15 degrees", () => {
    const { orientation, run } = placing();

    run("stamp.turn");
    expect(orientation.rotation).toBeCloseTo(QUARTER_TURN);
    run("stamp.turnBack");
    expect(orientation.rotation).toBeCloseTo(0);
    run("stamp.tilt");
    expect(orientation.rotation).toBeCloseTo(ROTATION_SNAP);
  });

  it("flips the next stamp", () => {
    const { orientation, run } = placing();

    run("stamp.flip");

    expect(orientation.flipX).toBe(true);
  });
});
