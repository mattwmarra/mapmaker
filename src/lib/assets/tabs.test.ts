import { describe, expect, it } from "vitest";
import type { Category, LibraryAsset } from "./library";
import { assetTabs, floorsTab, inTab, objectsTab, pathsTab, texturesTab } from "./tabs";

const labels = (tabs: { label: string }[]) => tabs.map((t) => t.label);

describe("assetTabs", () => {
  it("offers objects in every mode that places stamps or lights", () => {
    for (const mode of ["place", "scatter", "edit", "light"] as const) {
      expect(assetTabs(mode, "room", "patterns")).toEqual([objectsTab]);
    }
  });

  it("offers textures, terrain included, while painting", () => {
    expect(assetTabs("paint", "room", "patterns")).toEqual([texturesTab]);
  });

  it("offers path art while drawing paths", () => {
    expect(assetTabs("paint", "room", "patterns", true)).toEqual([pathsTab]);
  });

  it("offers the art each structure tool uses", () => {
    expect(labels(assetTabs("structure", "room", "patterns"))).toEqual(["Floors", "Walls"]);
    expect(labels(assetTabs("structure", "door", "doors"))).toEqual(["Doors"]);
    expect(labels(assetTabs("structure", "window", "windows"))).toEqual(["Windows"]);
    expect(assetTabs("structure", "floor", "patterns")).toEqual([floorsTab]);
    expect(labels(assetTabs("structure", "select", "patterns"))).toEqual(["Floors", "Walls", "Doors", "Windows"]);
  });

  it("offers nothing for sight walls", () => {
    expect(assetTabs("structure", "walls", "patterns")).toEqual([]);
  });

  it("adds the tab the structure editor asked for to the tool's own", () => {
    expect(labels(assetTabs("structure", "room", "doors"))).toEqual(["Floors", "Walls", "Doors"]);
  });
});

describe("inTab", () => {
  const asset = (name: string, category: Category): LibraryAsset => ({ path: `/lib/${name}.png`, name, folder: "", category });
  const assets = [
    asset("Barrel", "objects"),
    asset("Planks", "patterns"),
    asset("Mud", "terrain"),
    asset("Brick", "walls"),
    asset("Road", "other"),
  ];
  const names = (found: LibraryAsset[]) => found.map((a) => a.name);

  it("keeps only the categories the tab can pick", () => {
    expect(names(inTab(assets, objectsTab))).toEqual(["Barrel"]);
    expect(names(inTab(assets, floorsTab))).toEqual(["Planks"]);
    expect(names(inTab(assets, texturesTab))).toEqual(["Planks", "Mud"]);
  });
});
