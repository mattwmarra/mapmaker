import { describe, expect, it } from "vitest";
import { familyRun, resultIndex, withFamily, type AssetList, type Family } from "./family";
import type { FoundAsset } from "./library";

function found(name: string): FoundAsset {
  return { path: name, name, folder: "", category: "objects", source: "C:/lib", size: null, variants: 1 };
}

// Anvil, Barrel (a family of three), Crate, Drum.
const results: AssetList & { loaded: number[][] } = {
  total: 4,
  at: (i) => [found("Anvil"), { ...found("Barrel_A1"), variants: 3 }, found("Crate"), found("Drum")][i],
  loaded: [],
  load(first, last) {
    this.loaded.push([first, last]);
  },
};

const barrels: Family = { index: 1, path: "Barrel_A1", variants: ["Barrel_A1", "Barrel_A2", "Barrel_A3"].map(found) };

describe("withFamily", () => {
  it("shows the open family's variants in place of its representative", () => {
    const list = withFamily(results, barrels);

    expect(list.total).toBe(6);
    expect(Array.from({ length: list.total }, (_, i) => list.at(i)?.name)).toEqual([
      "Anvil",
      "Barrel_A1",
      "Barrel_A2",
      "Barrel_A3",
      "Crate",
      "Drum",
    ]);
  });

  it("loads the results the shown range falls on", () => {
    results.loaded = [];

    withFamily(results, barrels).load(2, 5);

    expect(results.loaded).toEqual([[1, 3]]);
  });
});

describe("resultIndex", () => {
  it("counts every variant as its representative", () => {
    expect([0, 1, 2, 3, 4].map((i) => resultIndex(barrels, i))).toEqual([0, 1, 1, 1, 2]);
    expect(resultIndex(null, 4)).toBe(4);
  });
});

describe("familyRun", () => {
  it("swaps the representative for the variants the run covers", () => {
    expect(familyRun(["Anvil", "Barrel_A1"], barrels, 0, 2)).toEqual(["Anvil", "Barrel_A1", "Barrel_A2"]);
    expect(familyRun(["Barrel_A1", "Crate"], barrels, 3, 4)).toEqual(["Barrel_A3", "Crate"]);
  });

  it("keeps a run inside the family to its variants", () => {
    expect(familyRun(["Barrel_A1"], barrels, 2, 3)).toEqual(["Barrel_A2", "Barrel_A3"]);
  });

  it("leaves a run alone when no family is open", () => {
    expect(familyRun(["Anvil", "Barrel_A1"], null, 0, 1)).toEqual(["Anvil", "Barrel_A1"]);
  });
});
