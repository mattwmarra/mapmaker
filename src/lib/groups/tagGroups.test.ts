import { describe, expect, it } from "vitest";
import { createGroup, groupRows, type AssetGroup } from "./groups";
import { tagGroups } from "./tagGroups";

const beds = { name: "Beds", paths: ["pack/bed.webp"] };
const chairs = { name: "Chairs", paths: ["pack/chair.webp"] };
const rugs = { name: "Rugs", paths: ["pack/rug.webp"] };
const sets = [
  { name: "Furniture", tags: ["Beds", "Chairs"] },
  { name: "Bedroom", tags: ["Beds"] },
];

const outline = (groups: AssetGroup[]) =>
  groupRows(groups, new Set(groups.map((g) => g.id)))
    .filter((r) => r.kind === "group")
    .map((r) => `${"  ".repeat(r.depth)}${r.group.name}`);

describe("tagGroups", () => {
  it("nests each tag under its first set and puts tags in no set at the top level", () => {
    expect(outline(tagGroups([], sets, [beds, chairs, rugs]))).toEqual(["Furniture", "  Beds", "  Chairs", "Rugs"]);
  });

  it("gives each tag group the tag's assets", () => {
    const chairGroup = tagGroups([], sets, [chairs]).find((g) => g.name === "Chairs");
    expect(chairGroup?.members).toEqual([{ path: "pack/chair.webp", weight: 1 }]);
  });

  it("reuses a set group of the same name and skips tags it already holds", () => {
    const furniture = createGroup("Furniture", []);
    const existing = [furniture, createGroup("Beds", [], furniture.id)];
    const added = tagGroups(existing, sets, [beds, chairs]);
    expect(outline([...existing, ...added])).toEqual(["Furniture", "  Beds", "  Chairs"]);
  });
});
