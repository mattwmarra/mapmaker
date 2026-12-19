import { describe, expect, it } from "vitest";
import { createGroup, groupPick, groupRows, moveGroup, setWeight, toggleMember, type AssetGroup } from "./groups";

const oak = "C:\\assets\\forest\\oak.png";
const pine = "C:\\assets\\forest\\pine.png";
const forestFolder = { path: "C:\\assets\\forest", pixelsPerCell: 200, folderKinds: {}, excluded: false, excludedFolders: [] };

describe("createGroup", () => {
  it("starts every member at weight 1", () => {
    expect(createGroup("Trees", [oak, pine]).members).toEqual([
      { path: oak, weight: 1 },
      { path: pine, weight: 1 },
    ]);
  });
});

describe("toggleMember", () => {
  it("adds an asset at weight 1, then removes it on the second toggle", () => {
    const added = toggleMember(createGroup("Trees", []), oak);
    expect(added.members).toEqual([{ path: oak, weight: 1 }]);
    expect(toggleMember(added, oak).members).toEqual([]);
  });
});

describe("setWeight", () => {
  it("changes only the named member", () => {
    const group = toggleMember(createGroup("Trees", [oak]), pine);
    expect(setWeight(group, pine, 4).members).toEqual([
      { path: oak, weight: 1 },
      { path: pine, weight: 4 },
    ]);
  });
});

describe("groupPick", () => {
  it("sizes members by their library folder and skips members whose folder is gone", () => {
    const group = toggleMember(createGroup("Trees", [oak]), "D:\\old\\birch.png");
    const pick = groupPick(group, [group], [forestFolder]);
    expect(pick).toEqual({ groupId: group.id, assets: [{ path: oak, pixelsPerCell: 200, weight: 1 }] });
  });

  it("draws from sub-groups as well as the group's own members", () => {
    const trees = createGroup("Trees", [oak]);
    const conifers = createGroup("Conifers", [pine], trees.id);
    const pick = groupPick(trees, [trees, conifers], [forestFolder]);
    expect(pick.assets.map((a) => a.path)).toEqual([oak, pine]);
  });
});

// Trees > Conifers > Pines, with Rocks beside Trees.
function forest() {
  const trees = createGroup("Trees", []);
  const conifers = createGroup("Conifers", [], trees.id);
  const pines = createGroup("Pines", [], conifers.id);
  const rocks = createGroup("Rocks", []);
  return { trees, conifers, pines, rocks, all: [trees, conifers, pines, rocks] };
}

const outline = (groups: AssetGroup[]) =>
  groupRows(groups, new Set(groups.map((g) => g.id)))
    .filter((r) => r.kind === "group")
    .map((r) => `${"  ".repeat(r.depth)}${r.group.name}`);

describe("groupRows", () => {
  it("indents sub-groups", () => {
    const { all } = forest();
    expect(outline(all)).toEqual(["Trees", "  Conifers", "    Pines", "Rocks"]);
  });

  it("lists an open group's members after its sub-groups and hides what collapsed groups hold", () => {
    const { trees, all } = forest();
    const rows = groupRows(all, new Set([trees.id])).map((r) => `${r.kind} ${r.group.name} ${r.depth}`);
    expect(rows).toEqual(["group Trees 0", "group Conifers 1", "members Trees 1", "group Rocks 0"]);
  });
});

describe("moveGroup", () => {
  it("moves a group, with its sub-groups, into another group", () => {
    const { trees, rocks, all } = forest();
    expect(outline(moveGroup(all, trees.id, rocks.id, "inside"))).toEqual([
      "Rocks",
      "  Trees",
      "    Conifers",
      "      Pines",
    ]);
  });

  it("places a group beside the target, under the target's parent", () => {
    const { conifers, rocks, all } = forest();
    expect(outline(moveGroup(all, rocks.id, conifers.id, "before"))).toEqual(["Trees", "  Rocks", "  Conifers", "    Pines"]);
    expect(outline(moveGroup(all, conifers.id, rocks.id, "after"))).toEqual(["Trees", "Rocks", "Conifers", "  Pines"]);
  });

  it("refuses to move a group into its own sub-group", () => {
    const { trees, pines, all } = forest();
    expect(moveGroup(all, trees.id, pines.id, "inside")).toBe(all);
  });

  it("moves a group to the top level when dropped below every group", () => {
    const { pines, all } = forest();
    expect(outline(moveGroup(all, pines.id, null, "inside"))).toEqual(["Trees", "  Conifers", "Rocks", "Pines"]);
  });
});
