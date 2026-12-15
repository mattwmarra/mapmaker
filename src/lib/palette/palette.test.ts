import { afterEach, describe, expect, it } from "vitest";
import type { Action } from "$lib/actions/action";
import { actions } from "$lib/actions/actions.svelte";
import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
import { actionEntries, rank, type Entry } from "./palette";

const entry = (label: string): Entry => ({ id: label, label, detail: "", key: "", run: () => {} });

const labels = (entries: Entry[]) => entries.map((e) => e.label);

function action(id: string, changes: Partial<Action> = {}): Action {
  return { id, label: id, group: "Test", scopes: ["global"], run: () => {}, ...changes };
}

describe("rank", () => {
  const entries = ["Resize Image", "Zoom In", "Zoom Out", "Save As", "Select All"].map(entry);

  it("puts letters that start words ahead of letters inside them", () => {
    expect(labels(rank(entries, "zi", []))).toEqual(["Zoom In", "Resize Image"]);
  });

  it("puts a run of letters ahead of the same letters scattered", () => {
    expect(labels(rank(entries, "sav", []))[0]).toBe("Save As");
  });

  it("drops labels missing a letter of the query", () => {
    expect(labels(rank(entries, "zq", []))).toEqual([]);
  });

  it("lifts what was run lately over a slightly closer match", () => {
    expect(labels(rank(entries, "zo", ["Zoom Out"]))).toEqual(["Zoom Out", "Zoom In"]);
  });

  it("lists what was run lately first, newest first, with no query", () => {
    expect(labels(rank(entries, "", ["Save As", "Zoom Out"]))).toEqual([
      "Save As",
      "Zoom Out",
      "Resize Image",
      "Zoom In",
      "Select All",
    ]);
  });

  it("matches the detail when the label alone misses", () => {
    const rectangle = { ...entry("Rectangle"), detail: "Paint" };

    expect(rank([rectangle, entry("Rectangle Select")], "paint rect", [])).toEqual([rectangle]);
  });
});

describe("actionEntries", () => {
  let unregister = () => {};

  afterEach(() => {
    unregister();
    hotkeys.changes = {};
  });

  function listed(registered: Action[], scopes = ["global"]) {
    unregister = actions.register(registered);
    return actionEntries(actions.all, scopes, (id) => hotkeys.label(id));
  }

  it("shows each action's key", () => {
    expect(listed([action("turn", { keys: ["KeyR"] })])[0].key).toBe("R");
  });

  it("shows the key the user moved an action to", () => {
    hotkeys.changes = { turn: ["Ctrl+Shift+KeyT"] };

    expect(listed([action("turn", { keys: ["KeyR"] })])[0].key).toBe("Ctrl+Shift+T");
  });

  it("leaves out actions that only work while their key is down", () => {
    const pan = action("pan", { hold: { press: () => {}, release: () => {} } });

    expect(listed([pan, action("fit")]).map((e) => e.id)).toEqual(["fit"]);
  });

  it("switches to a tool's mode before choosing the tool from another mode", () => {
    const ran: string[] = [];
    const room = action("room", { scopes: ["structure"], run: () => ran.push("room") });
    const structure = action("structure", { tools: ["room"], run: () => ran.push("structure") });

    listed([structure, room], ["global", "paint"])[1].run();

    expect(ran).toEqual(["structure", "room"]);
  });
});
