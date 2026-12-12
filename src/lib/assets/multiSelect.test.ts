import { describe, expect, it } from "vitest";
import { selectAssets } from "./multiSelect";

const order = ["a", "b", "c", "d", "e"];
const plain = { ctrl: false, shift: false };
const ctrl = { ctrl: true, shift: false };
const shift = { ctrl: false, shift: true };

describe("selectAssets", () => {
  it("replaces the selection on a plain click", () => {
    expect(selectAssets(order, ["a", "b"], "a", "d", plain)).toEqual({ selected: ["d"], anchor: "d" });
  });

  it("toggles one asset on Ctrl+click and moves the anchor to it", () => {
    expect(selectAssets(order, ["a"], "a", "c", ctrl)).toEqual({ selected: ["a", "c"], anchor: "c" });
    expect(selectAssets(order, ["a", "c"], "c", "a", ctrl)).toEqual({ selected: ["c"], anchor: "a" });
  });

  it("selects the run between the anchor and a Shift+click in either direction", () => {
    expect(selectAssets(order, ["b"], "b", "d", shift)).toEqual({ selected: ["b", "c", "d"], anchor: "b" });
    expect(selectAssets(order, ["d"], "d", "b", shift)).toEqual({ selected: ["b", "c", "d"], anchor: "d" });
  });

  it("adds the run to the selection on Ctrl+Shift+click", () => {
    expect(selectAssets(order, ["a", "c"], "c", "e", { ctrl: true, shift: true })).toEqual({
      selected: ["a", "c", "d", "e"],
      anchor: "c",
    });
  });

  it("treats Shift+click as a plain click when the anchor is filtered out of view", () => {
    expect(selectAssets(["c", "d"], ["a"], "a", "d", shift)).toEqual({ selected: ["d"], anchor: "d" });
  });
});
