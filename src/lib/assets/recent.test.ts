import { describe, expect, it } from "vitest";
import { addRecent, recentLimit } from "./recent";

describe("addRecent", () => {
  it("puts the newest pick first", () => {
    expect(addRecent(["C:/lib/oak.png"], "C:/lib/pine.png")).toEqual(["C:/lib/pine.png", "C:/lib/oak.png"]);
  });

  it("moves a picked-again asset to the front instead of listing it twice", () => {
    const paths = ["C:/lib/pine.png", "C:/lib/oak.png", "C:/lib/fern.png"];
    expect(addRecent(paths, "C:/lib/oak.png")).toEqual(["C:/lib/oak.png", "C:/lib/pine.png", "C:/lib/fern.png"]);
  });

  it("treats either slash as the same path", () => {
    expect(addRecent(["C:\\lib\\oak.png"], "C:/lib/oak.png")).toEqual(["C:/lib/oak.png"]);
  });

  it("forgets the oldest past the limit", () => {
    const paths = Array.from({ length: recentLimit }, (_, i) => `C:/lib/${i}.png`);
    const added = addRecent(paths, "C:/lib/new.png");
    expect(added).toHaveLength(recentLimit);
    expect(added[0]).toBe("C:/lib/new.png");
    expect(added).not.toContain(`C:/lib/${recentLimit - 1}.png`);
  });
});
