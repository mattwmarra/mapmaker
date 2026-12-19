import { describe, expect, it } from "vitest";
import { excludedPlaces, folderKey, folderRows, scopeLabel, sourceName } from "./folders";
import type { LibraryFolder, Source } from "./library";

const pack = "D:/packs/FA_Objects_A_v3.54.dungeondraft_pack";
const trees = "C:/assets/trees";

function folder(source: string, path: string, excluded = false): LibraryFolder {
  return { source, folder: path, count: 1, excluded };
}

const folders = [
  folder(pack, ""),
  folder(pack, "Rocks-Large"),
  folder(pack, "Rocks"),
  folder(pack, "Rocks/Moss", true),
  folder(pack, "Rocks/Moss/Wet"),
  folder(trees, ""),
  folder(trees, "Oak"),
];

const names = (rows: { name: string }[]) => rows.map((r) => r.name);

describe("folderRows", () => {
  it("shows each source as a root, in library order, with its folders hidden until it is expanded", () => {
    expect(names(folderRows(folders, new Set()))).toEqual(["FA_Objects_A_v3.54", "trees"]);
  });

  it("puts subfolders right after their folder, ahead of names that sort between", () => {
    const expanded = new Set([folderKey(pack, ""), folderKey(pack, "Rocks"), folderKey(pack, "Rocks/Moss")]);

    const rows = folderRows(folders, expanded);

    expect(names(rows)).toEqual(["FA_Objects_A_v3.54", "Rocks", "Moss", "Wet", "Rocks-Large", "trees"]);
    expect(rows.map((r) => r.depth)).toEqual([0, 1, 2, 3, 1, 0]);
  });

  it("marks the rows that have subfolders", () => {
    const rows = folderRows(folders, new Set([folderKey(pack, "")]));

    expect(rows.filter((r) => r.parent).map((r) => r.name)).toEqual(["FA_Objects_A_v3.54", "Rocks", "trees"]);
  });

  it("dims an excluded folder and everything below it", () => {
    const expanded = new Set([folderKey(pack, ""), folderKey(pack, "Rocks"), folderKey(pack, "Rocks/Moss")]);

    const dimmed = folderRows(folders, expanded).filter((r) => r.dimmed);

    expect(names(dimmed)).toEqual(["Moss", "Wet"]);
  });
});

describe("scopeLabel", () => {
  it("names the source without its pack extension, then each folder", () => {
    expect(scopeLabel({ source: pack, folder: "Flora/Vines" })).toBe("FA_Objects_A_v3.54 / Flora / Vines");
    expect(sourceName("C:\\assets\\trees")).toBe("trees");
  });
});

describe("excludedPlaces", () => {
  function source(path: string, excluded: boolean, excludedFolders: string[] = []): Source {
    return { path, pixelsPerCell: 256, folderKinds: {}, excluded, excludedFolders };
  }

  const sources = [source(pack, false, ["Rocks/Moss", "Flora"]), source(trees, true, ["Oak"])];

  it("lists excluded sources, and the excluded folders of the rest, for a search of the whole library", () => {
    expect(excludedPlaces(sources, null)).toEqual([
      { source: pack, folder: "Rocks/Moss" },
      { source: pack, folder: "Flora" },
      { source: trees, folder: null },
    ]);
  });

  it("lists only the excluded folders inside a scoped folder", () => {
    expect(excludedPlaces(sources, { source: pack, folder: "Rocks" })).toEqual([{ source: pack, folder: "Rocks/Moss" }]);
    expect(excludedPlaces(sources, { source: pack, folder: null })).toHaveLength(2);
  });
});
