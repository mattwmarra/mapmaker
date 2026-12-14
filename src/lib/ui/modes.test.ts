import { describe, expect, it } from "vitest";
import type { Action } from "$lib/actions/action";
import { HeldKeys } from "$lib/hotkeys/heldKeys";
import { ModeSwitch } from "./modeSwitch.svelte";
import { keyScopes, modeActions, type Mode } from "./modes";

function tool(id: string, active: () => boolean, run: () => void): Action {
  return { id, label: id, group: "Test", scopes: ["paint"], active, run };
}

// Paint mode with two drawing tools, so its key has something to step through.
function page(start: Mode) {
  const followed: Mode[] = [];
  const modeSwitch = new ModeSwitch((next) => followed.push(next));
  modeSwitch.mode = start;
  let drawing = "brush";
  const drawings = ["brush", "fill"].map((d) => tool(`paint.${d}`, () => drawing === d, () => (drawing = d)));
  const all = [...modeActions(modeSwitch, { paint: drawings }), ...drawings];
  const keys = new HeldKeys();
  const action = (id: string) => all.find((a) => a.id === id)!;
  const press = (code: string, id: string, time = 0, step: 1 | -1 = 1) =>
    keys.press({ chord: code, code, repeat: false, time }, { action: action(id), step }, all);
  const release = (code: string, time: number) => keys.release(code, time);
  return { modeSwitch, followed, drawing: () => drawing, action, press, release };
}

describe("mode actions", () => {
  it("puts the modes on 1 to 6 in the order a map is built", () => {
    const { action } = page("place");

    const keys = ["paint", "structure", "path", "place", "scatter", "light"].map((m) => action(`mode.${m}`).keys);

    expect(keys).toEqual([["Digit1"], ["Digit2"], ["Digit3"], ["Digit4"], ["Digit5"], ["Digit6"]]);
  });

  it("switches for good on a tap of a mode key, moving to a layer the mode can use", () => {
    const { modeSwitch, followed, press, release } = page("place");

    press("Digit1", "mode.paint", 1000);
    release("Digit1", 1100);

    expect(modeSwitch).toMatchObject({ mode: "paint", previous: "place", borrowed: [] });
    expect(followed).toEqual(["paint"]);
  });

  it("borrows a mode while its key is held, leaving the chosen mode and layer alone", () => {
    const { modeSwitch, followed, press, release } = page("place");

    press("Digit6", "mode.light", 1000);
    expect(modeSwitch.active).toBe("light");
    release("Digit6", 2000);

    expect(modeSwitch).toMatchObject({ mode: "place", active: "place", borrowed: [] });
    expect(followed).toEqual([]);
  });

  it("steps through the active mode's tools on its key, and back with Shift", () => {
    const { drawing, press, release } = page("paint");

    press("Digit1", "mode.paint");
    release("Digit1", 100);
    expect(drawing()).toBe("fill");
    press("Digit1", "mode.paint", 200, -1);

    expect(drawing()).toBe("brush");
  });

  it("toggles Edit with Tab, back to the mode it came from", () => {
    const { modeSwitch, action } = page("structure");

    action("mode.edit").run();
    expect(modeSwitch.mode).toBe("edit");
    action("mode.edit").run();

    expect(modeSwitch.mode).toBe("structure");
  });

  it("goes back to the previous mode", () => {
    const { modeSwitch, action } = page("place");

    action("mode.light").run();
    action("mode.previous").run();

    expect(modeSwitch.mode).toBe("place");
  });

  it("borrows Edit on Ctrl only while placing or scattering", () => {
    expect(page("scatter").action("mode.borrowEdit").enabled?.()).toBe(true);
    expect(page("paint").action("mode.borrowEdit").enabled?.()).toBe(false);
  });

  it("ends every borrow on a switch for good", () => {
    const { modeSwitch } = page("place");

    modeSwitch.borrow("edit");
    modeSwitch.choose("light");

    expect(modeSwitch).toMatchObject({ mode: "light", borrowed: [] });
  });
});

describe("keyScopes", () => {
  it("narrows Place mode to placing or selecting, and Structure mode to its tool", () => {
    expect(keyScopes("place", true, "room")).toEqual(["global", "place", "place.placing"]);
    expect(keyScopes("place", false, "room")).toEqual(["global", "place", "place.selecting"]);
    expect(keyScopes("structure", false, "floor")).toEqual(["global", "structure", "structure.floor"]);
    expect(keyScopes("light", false, "room")).toEqual(["global", "light"]);
  });
});
