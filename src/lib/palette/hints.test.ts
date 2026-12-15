import { describe, expect, it } from "vitest";
import type { Action } from "$lib/actions/action";
import { toolHints } from "./hints";

function action(id: string, changes: Partial<Action> = {}): Action {
  return { id, label: id, group: "Structure", scopes: ["structure"], run: () => {}, ...changes };
}

const structureMode = (active: boolean) =>
  action("mode.structure", {
    group: "Modes",
    scopes: ["global"],
    description: "Draw rooms",
    tools: ["structure.room"],
    active: () => active,
  });

describe("toolHints", () => {
  it("describes the active tool rather than its mode", () => {
    const room = action("structure.room", { description: "Draw a room", active: () => true });

    expect(toolHints([structureMode(true), room], ["global", "structure"]).description).toBe("Draw a room");
  });

  it("falls back to the mode's description", () => {
    const room = action("structure.room", { description: "Draw a room", active: () => false });

    expect(toolHints([structureMode(true), room], ["global", "structure"]).description).toBe("Draw rooms");
  });

  it("lists the keys of the mode but not those that work everywhere", () => {
    const keys = [action("structure.delete"), action("undo", { scopes: ["global"] }), action("paint.erase", { scopes: ["paint"] })];

    expect(toolHints(keys, ["global", "structure"]).keyed.map((a) => a.id)).toEqual(["structure.delete"]);
  });

  it("leaves out keys that repeat", () => {
    const nudge = action("nudge", { repeat: true });

    expect(toolHints([nudge], ["global", "structure"]).keyed).toEqual([]);
  });

  it("lists Ctrl's borrow of Edit mode where it is on", () => {
    const borrow = action("mode.borrowEdit", { group: "Modes", scopes: ["global"] });

    expect(toolHints([borrow], ["global", "place"]).keyed).toEqual([borrow]);
  });
});
