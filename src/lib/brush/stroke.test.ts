import { describe, expect, it } from "vitest";
import { dabsToward } from "./stroke";

describe("dabsToward", () => {
  it("fills a long jump with evenly spaced dabs", () => {
    expect(dabsToward({ x: 0, y: 0 }, { x: 35, y: 0 }, 10)).toEqual([
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      { x: 30, y: 0 },
    ]);
  });

  it("adds nothing until the pointer has moved a full spacing", () => {
    expect(dabsToward({ x: 0, y: 0 }, { x: 6, y: 8 }, 12)).toEqual([]);
  });

  it("follows diagonal movement", () => {
    expect(dabsToward({ x: 0, y: 0 }, { x: 6, y: 8 }, 5)).toEqual([
      { x: 3, y: 4 },
      { x: 6, y: 8 },
    ]);
  });
});
