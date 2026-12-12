import { describe, expect, it } from "vitest";
import { createGroup, groupPick, setWeight, toggleMember } from "./groups";

const oak = "C:\\assets\\forest\\oak.png";
const pine = "C:\\assets\\forest\\pine.png";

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
    const pick = groupPick(group, [{ path: "C:\\assets\\forest", pixelsPerCell: 200 }]);
    expect(pick).toEqual({ groupId: group.id, assets: [{ path: oak, pixelsPerCell: 200, weight: 1 }] });
  });
});
