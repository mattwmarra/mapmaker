import { describe, expect, it } from "vitest";
import { Selection } from "./selection";

describe("Selection", () => {
  it("toggles a stamp in and out", () => {
    const selection = new Selection();
    selection.set(["a"]);

    selection.toggle("b");
    expect([...selection.ids]).toEqual(["a", "b"]);
    selection.toggle("a");
    expect([...selection.ids]).toEqual(["b"]);
  });

  it("forgets stamps that were removed from the map", () => {
    const selection = new Selection();
    selection.set(["a", "b", "c"]);

    selection.retain(new Set(["a", "c"]));

    expect([...selection.ids]).toEqual(["a", "c"]);
  });

  it("does not notify when nothing was removed", () => {
    const selection = new Selection();
    selection.set(["a"]);
    let calls = 0;
    selection.subscribe(() => calls++);

    selection.retain(new Set(["a", "b"]));

    expect(calls).toBe(1);
  });
});
