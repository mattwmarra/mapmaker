import { describe, expect, it } from "vitest";
import { QUARTER_TURN, ROTATION_SNAP } from "$lib/edit/transform";
import { Orientation } from "./orientation";
import { PlaceOrder } from "./placeOrder";
import { stampActions } from "./stampActions";

function placing() {
  const orientation = new Orientation();
  const order = new PlaceOrder(() => ({ groupId: "rocks", assets: ["a", "b"].map((path) => ({ path, pixelsPerCell: 256, weight: 1 })) }));
  const actions = stampActions(orientation, order);
  const run = (id: string) => actions.find((a) => a.id === id)?.run();
  return { orientation, order, run };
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

  it("steps back to the stamp just placed and on to another from the group", () => {
    const { order, run } = placing();
    const placed = order.current;
    order.placed();

    run("stamp.previous");
    expect(order.current).toBe(placed);
    run("stamp.next");
    expect(order.at).toBe(1);
  });
});
