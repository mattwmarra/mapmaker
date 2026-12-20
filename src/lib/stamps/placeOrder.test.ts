import { describe, expect, it } from "vitest";
import type { Pick } from "$lib/assets/pick";
import { PlaceOrder } from "./placeOrder";

const asset = (path: string) => ({ path, pixelsPerCell: 256, weight: 1 });
const group: Pick = { groupId: "rocks", assets: ["a", "b", "c", "d"].map(asset) };

function placingFrom(first: Pick) {
  let pick = first;
  const order = new PlaceOrder(() => pick);
  return { order, pickAgain: (next: Pick) => (pick = next) };
}

describe("PlaceOrder", () => {
  it("brings back the stamp just placed one step back", () => {
    const { order } = placingFrom(group);
    const liked = order.current;
    order.placed();
    order.back();

    expect(order.current).toBe(liked);
  });

  it("draws another without placing, and can return to the one passed over", () => {
    const { order } = placingFrom(group);
    const passed = order.current;
    order.forward();
    order.back();

    expect(order.current).toBe(passed);
  });

  it("steps forward through what was seen before drawing anew", () => {
    const { order } = placingFrom(group);
    order.forward();
    const second = order.current;
    order.back();
    order.forward();

    expect(order.current).toBe(second);
    expect(order.drawn).toHaveLength(2);
  });

  it("keeps a stamp placed from further back right behind the next one", () => {
    const { order } = placingFrom(group);
    const first = order.current;
    order.forward();
    order.forward();
    order.back();
    order.back();
    order.placed();
    order.back();

    expect(order.current).toBe(first);
  });

  it("carries on when the same assets are picked again", () => {
    const { order, pickAgain } = placingFrom(group);
    order.forward();
    const at = order.current;
    pickAgain({ ...group, assets: [...group.assets] });

    expect(order.current).toBe(at);
  });

  it("starts over for a different pick", () => {
    const { order, pickAgain } = placingFrom(group);
    order.forward();
    pickAgain({ groupId: null, assets: [asset("e")] });

    expect(order.current.path).toBe("e");
    expect(order.drawn).toHaveLength(1);
    expect(order.varied).toBe(false);
  });
});
