import { describe, expect, it } from "vitest";
import type { Action } from "$lib/actions/action";
import { defaultActions } from "./defaultKeys.fixture";
import { actionFor, assign, clashes, effectiveKeys, onRelease, SPRING_MS, type KeyChanges } from "./keymap";
import { layouts } from "./layouts.fixture";

function action(id: string, scopes: string[], keys: string[], more: Partial<Action> = {}): Action {
  return { id, label: id, group: "Test", scopes, keys, run: () => {}, ...more };
}

const undo = action("history.undo", ["global"], ["Ctrl+KeyZ"]);
const redo = action("history.redo", ["global"], ["Ctrl+Shift+KeyZ", "Ctrl+KeyY"]);
const paintErase = action("paint.erase", ["paint"], ["KeyX"]);
const lightShadow = action("light.shadow", ["light"], ["KeyX"]);
const floorBrush = action("floor.brush", ["structure.floor"], ["KeyA"]);
const structureSelect = action("structure.select", ["structure"], ["KeyQ"]);
const paintMode = action("mode.paint", ["global"], ["Digit3"], { tools: ["paint.brush"] });
const all = [undo, redo, paintErase, lightShadow, floorBrush, structureSelect, paintMode];

function keysOf(changes: KeyChanges, actions = all) {
  return Object.fromEntries(effectiveKeys(actions, changes, null).map((b) => [b.action.id, b.chords]));
}

describe("effectiveKeys", () => {
  it("keeps the defaults until the user changes them", () => {
    expect(keysOf({})["history.redo"]).toEqual(["Ctrl+Shift+KeyZ", "Ctrl+KeyY"]);
  });

  it("uses exactly the saved keys of a changed action", () => {
    expect(keysOf({ "history.redo": ["Ctrl+KeyR"] })["history.redo"]).toEqual(["Ctrl+KeyR"]);
  });

  it("leaves an action with an empty saved list without a key", () => {
    expect(keysOf({ "history.undo": [] })["history.undo"]).toEqual([]);
  });

  it("ignores saved ids that no longer exist", () => {
    const keys = keysOf({ "map.print": ["Ctrl+KeyZ"] });
    expect(keys["history.undo"]).toEqual(["Ctrl+KeyZ"]);
    expect(keys).not.toHaveProperty("map.print");
  });

  it("drops a default the user gave to an action it would clash with", () => {
    const keys = keysOf({ "history.undo": ["Ctrl+KeyY"] });
    expect(keys["history.redo"]).toEqual(["Ctrl+Shift+KeyZ"]);
  });

  it("drops a default taken by Shift stepping back through another action's tools", () => {
    const snap = action("grid.snap", ["global"], ["Shift+Digit3"]);
    expect(keysOf({ "mode.paint": ["Digit3"] }, [paintMode, snap])["grid.snap"]).toEqual([]);
  });

  it("moves Ctrl defaults to follow the letter on the user's layout", () => {
    const [binding] = effectiveKeys([undo], {}, layouts.AZERTY);
    expect(binding.chords).toEqual(["Ctrl+KeyW"]);
  });
});

describe("clashes", () => {
  const bindings = effectiveKeys(all, {}, null);

  it("allows the same key in two modes", () => {
    expect(clashes(bindings, lightShadow, "KeyX")).toEqual([]);
  });

  it("finds a global key clashing with a key in any mode", () => {
    expect(clashes(bindings, undo, "KeyX")).toEqual([paintErase, lightShadow]);
  });

  it("finds a mode key clashing with a key of one of its tools", () => {
    expect(clashes(bindings, structureSelect, "KeyA")).toEqual([floorBrush]);
  });

  it("counts Shift with a key of an action with tools as taken", () => {
    expect(clashes(bindings, undo, "Shift+Digit3")).toEqual([paintMode]);
  });
});

describe("assign", () => {
  it("takes the key from the action that had it", () => {
    const changes = assign(all, {}, undo, "Ctrl+KeyY");
    const keys = keysOf(changes);

    expect(keys["history.undo"]).toEqual(["Ctrl+KeyY"]);
    expect(keys["history.redo"]).toEqual(["Ctrl+Shift+KeyZ"]);
  });

  it("takes the key from a changed action too, leaving it without one", () => {
    const changes = assign(all, { "history.redo": ["Ctrl+KeyR"] }, undo, "Ctrl+KeyR");
    expect(keysOf(changes)["history.redo"]).toEqual([]);
  });

  it("gives a default back once the action that took it is reset", () => {
    const changes = assign(all, {}, undo, "Ctrl+KeyY");
    delete changes["history.undo"];

    expect(keysOf(changes)["history.redo"]).toEqual(["Ctrl+Shift+KeyZ", "Ctrl+KeyY"]);
  });
});

describe("actionFor", () => {
  const bindings = effectiveKeys(all, {}, null);
  const lightMode = ["global", "light"];

  it("runs the action whose key works in the active scopes", () => {
    expect(actionFor(bindings, "KeyX", lightMode)?.action).toBe(lightShadow);
    expect(actionFor(bindings, "KeyX", ["global", "paint"])?.action).toBe(paintErase);
    expect(actionFor(bindings, "KeyA", ["global", "structure", "structure.room"])).toBeUndefined();
  });

  it("steps forward on the key and back with Shift", () => {
    expect(actionFor(bindings, "Digit3", lightMode)).toEqual({ action: paintMode, step: 1 });
    expect(actionFor(bindings, "Shift+Digit3", lightMode)).toEqual({ action: paintMode, step: -1 });
  });
});

describe("onRelease", () => {
  it("switches on a quick tap and gives back after a long hold or a use", () => {
    expect(onRelease({ ms: 120, used: false, modifier: false })).toBe("switch");
    expect(onRelease({ ms: SPRING_MS + 1, used: false, modifier: false })).toBe("giveBack");
    expect(onRelease({ ms: 120, used: true, modifier: false })).toBe("giveBack");
  });

  it("always gives back a modifier held alone", () => {
    expect(onRelease({ ms: 50, used: false, modifier: true })).toBe("giveBack");
  });
});

describe("default keys", () => {
  it("gives every action its own id", () => {
    const ids = defaultActions.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(Object.keys(layouts))("have no clashes on %s", (name) => {
    const bindings = effectiveKeys(defaultActions, {}, layouts[name]);
    const clashing = bindings.flatMap(({ action, chords }) =>
      chords.flatMap((chord) => clashes(bindings, action, chord).map((other) => `${action.id} ${chord} ${other.id}`)),
    );
    expect(clashing).toEqual([]);
  });
});
