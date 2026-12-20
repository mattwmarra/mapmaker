import { describe, expect, it } from "vitest";
import { excludedWithParent, folderTrees, type FolderNode } from "./folderTree";

const pack = "C:/Packs/FA_Objects_A_v3.54.dungeondraft_pack";
const folder = (folder: string, count: number, source = pack) => ({ source, folder, count, excluded: false });

const outline = (node: FolderNode, depth = 0): string[] => [
  `${"  ".repeat(depth)}${node.name} ${node.count}`,
  ...node.children.flatMap((child) => outline(child, depth + 1)),
];

describe("folderTrees", () => {
  it("nests each folder under its parent in natural name order", () => {
    const trees = folderTrees([
      folder("", 30),
      folder("Furniture", 20),
      folder("Furniture/Tables_10", 5),
      folder("Furniture/Tables_2", 15),
      folder("Flora", 10),
    ]);
    expect(outline(trees.get(pack)!)).toEqual([
      " 30",
      "  Flora 10",
      "  Furniture 20",
      "    Tables_2 15",
      "    Tables_10 5",
    ]);
  });

  it("keeps each source's folders apart", () => {
    const trees = folderTrees([folder("", 4), folder("Rugs", 4), folder("", 2, "D:/Art"), folder("Rugs", 2, "D:/Art")]);
    expect(outline(trees.get("D:/Art")!)).toEqual([" 2", "  Rugs 2"]);
  });

  it("adds a folder that only holds other folders, counting what they hold", () => {
    const trees = folderTrees([folder("Flora/Trees", 6), folder("Flora/Bushes", 3)]);
    expect(outline(trees.get(pack)!)).toEqual([" 9", "  Flora 9", "    Bushes 3", "    Trees 6"]);
  });
});

describe("excludedWithParent", () => {
  it("is true below an excluded folder at any depth", () => {
    expect(excludedWithParent("Flora/Trees/Pines", ["Flora"])).toBe(true);
  });

  it("is false for the excluded folder itself and for folders that only share its name's start", () => {
    expect(excludedWithParent("Flora", ["Flora"])).toBe(false);
    expect(excludedWithParent("Floral_Rugs", ["Flora"])).toBe(false);
  });
});
