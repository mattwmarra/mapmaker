import { describe, expect, it } from "vitest";
import { visibleRows } from "./grid";

describe("visibleRows", () => {
  it("covers the viewport plus a little overscan on each side", () => {
    expect(visibleRows(1000, 400, 100, 50)).toEqual({ first: 8, last: 16 });
  });

  it("stays within the list at either end", () => {
    expect(visibleRows(0, 400, 100, 50)).toEqual({ first: 0, last: 6 });
    expect(visibleRows(4800, 400, 100, 50)).toEqual({ first: 46, last: 50 });
  });
});
