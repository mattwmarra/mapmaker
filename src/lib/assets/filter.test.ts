import { describe, expect, it } from "vitest";
import { filterAssets, folderCounts, folderList, sortByName, visibleFolders } from "./filter";
import type { LibraryAsset } from "./library";

function asset(folder: string, name: string): LibraryAsset {
  return { path: `/lib/${folder}/${name}.png`, name, folder, category: "objects" };
}

const assets = [
  asset("Aquatic/Clutter/Paper_Goods", "Ledger_Paper_Aged_A1_1x1"),
  asset("Aquatic/Clutter/Paper_Goods", "Proclamation_Paper_White_A1_1x1"),
  asset("Aquatic/Clutter/Glassware", "Bottle_Green_A1_1x1"),
  asset("Aquatic_Extra", "Coral_A1_2x2"),
  asset("", "Loose_Rock"),
];

describe("folderList", () => {
  it("includes parent folders and skips the root", () => {
    expect(folderList(assets)).toEqual([
      "Aquatic",
      "Aquatic/Clutter",
      "Aquatic/Clutter/Glassware",
      "Aquatic/Clutter/Paper_Goods",
      "Aquatic_Extra",
    ]);
  });

  it("puts subfolders right after their folder, ahead of names that sort between", () => {
    const rocks = [asset("Rocks-Large", "Boulder"), asset("Rocks/Moss", "Mossy_Rock")];
    expect(folderList(rocks)).toEqual(["Rocks", "Rocks/Moss", "Rocks-Large"]);
  });
});

describe("folderCounts", () => {
  it("counts each asset toward its folder and every folder above it", () => {
    const counts = folderCounts(assets);
    expect(counts.get("Aquatic")).toBe(3);
    expect(counts.get("Aquatic/Clutter/Glassware")).toBe(1);
    expect(counts.has("")).toBe(false);
  });
});

describe("visibleFolders", () => {
  it("hides folders under a collapsed parent", () => {
    const folders = folderList(assets);
    expect(visibleFolders(folders, new Set(["Aquatic"]))).toEqual(["Aquatic", "Aquatic/Clutter", "Aquatic_Extra"]);
  });
});

describe("filterAssets", () => {
  const names = (found: typeof assets) => found.map((a) => a.name);

  it("shows a folder's subfolders without matching folders that only share a prefix", () => {
    expect(names(filterAssets(assets, "Aquatic", ""))).toEqual([
      "Ledger_Paper_Aged_A1_1x1",
      "Proclamation_Paper_White_A1_1x1",
      "Bottle_Green_A1_1x1",
    ]);
  });

  it("needs every search word to match, in any order, case-insensitively", () => {
    expect(names(filterAssets(assets, "", "white paper"))).toEqual(["Proclamation_Paper_White_A1_1x1"]);
  });

  it("matches search words against the folder path too", () => {
    expect(names(filterAssets(assets, "", "glassware"))).toEqual(["Bottle_Green_A1_1x1"]);
  });
});

describe("sortByName", () => {
  it("sorts by name ignoring case, with numbers in numeric order", () => {
    const barrels = [asset("b", "barrel_10"), asset("a", "Crate"), asset("c", "Barrel_2"), asset("a", "anvil")];
    expect(sortByName(barrels).map((a) => a.name)).toEqual(["anvil", "Barrel_2", "barrel_10", "Crate"]);
  });
});
