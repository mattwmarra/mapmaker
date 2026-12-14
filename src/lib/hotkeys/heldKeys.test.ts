import { describe, expect, it } from "vitest";
import type { Action } from "$lib/actions/action";
import { HeldKeys } from "./heldKeys";
import { SPRING_MS } from "./keymap";

// An action that writes down everything done to it, in order.
function recorded(more: Partial<Action> = {}) {
  const calls: string[] = [];
  const action: Action = { id: "test", label: "Test", group: "Test", scopes: ["global"], run: () => calls.push("run"), ...more };
  return { action, calls };
}

function momentary() {
  const { action, calls } = recorded();
  action.momentary = { borrow: () => calls.push("borrow"), giveBack: () => calls.push("giveBack") };
  return { action, calls };
}

const press = (chord: string, time = 0, repeat = false) => ({ chord, code: chord, repeat, time });

describe("HeldKeys", () => {
  it("runs a plain action and reports it used the key", () => {
    const { action, calls } = recorded();

    expect(new HeldKeys().press(press("KeyZ"), { action, step: 1 }, [action])).toBe(true);
    expect(calls).toEqual(["run"]);
  });

  it("leaves a key no action wants to the page", () => {
    expect(new HeldKeys().press(press("KeyZ"), undefined, [])).toBe(false);
  });

  it("ignores a held key repeating unless the action repeats", () => {
    const keys = new HeldKeys();
    const undo = recorded();
    const nudge = recorded({ repeat: true });

    keys.press(press("KeyZ", 0, true), { action: undo.action, step: 1 }, []);
    keys.press(press("ArrowLeft", 0, true), { action: nudge.action, step: 1 }, []);

    expect(undo.calls).toEqual([]);
    expect(nudge.calls).toEqual(["run"]);
  });

  it("switches modes for good on a quick tap of a mode key", () => {
    const keys = new HeldKeys();
    const { action, calls } = momentary();

    keys.press(press("Digit1", 1000), { action, step: 1 }, [action]);
    keys.release("Digit1", 1100);

    expect(calls).toEqual(["borrow", "run"]);
  });

  it("gives a borrowed mode back after a long hold", () => {
    const keys = new HeldKeys();
    const { action, calls } = momentary();

    keys.press(press("Digit1", 1000), { action, step: 1 }, [action]);
    keys.press(press("Digit1", 1030, true), { action, step: 1 }, [action]);
    keys.release("Digit1", 1000 + SPRING_MS + 50);

    expect(calls).toEqual(["borrow", "giveBack"]);
  });

  it("gives a borrowed mode back after a pointer press or another key while held", () => {
    const keys = new HeldKeys();
    const clicked = momentary();
    const typed = momentary();

    keys.press(press("Digit1"), { action: clicked.action, step: 1 }, []);
    keys.used();
    keys.release("Digit1", 100);
    keys.press(press("Digit2"), { action: typed.action, step: 1 }, []);
    keys.press(press("KeyX"), undefined, []);
    keys.release("Digit2", 100);

    expect(clicked.calls).toEqual(["borrow", "giveBack"]);
    expect(typed.calls).toEqual(["borrow", "giveBack"]);
  });

  it("always gives back a modifier tapped alone", () => {
    const keys = new HeldKeys();
    const { action, calls } = momentary();

    keys.press({ chord: "Ctrl", code: "ControlLeft", repeat: false, time: 0 }, { action, step: 1 }, []);
    keys.release("ControlLeft", 50);

    expect(calls).toEqual(["borrow", "giveBack"]);
  });

  it("steps through the tools of the active mode instead of borrowing it", () => {
    const keys = new HeldKeys();
    const chosen: string[] = [];
    const tools = ["brush", "rectangle"].map((id) => recorded({ id, active: () => id === "brush", run: () => chosen.push(id) }));
    const { action, calls } = momentary();
    action.tools = ["brush", "rectangle"];
    action.active = () => true;
    const all = [action, ...tools.map((t) => t.action)];

    keys.press(press("Digit3"), { action, step: 1 }, all);
    keys.release("Digit3", 100);
    keys.press(press("Shift+Digit3"), { action, step: -1 }, all);

    expect(chosen).toEqual(["rectangle", "rectangle"]);
    expect(calls).toEqual([]);
  });

  it("tells a hold action how long it was held and whether it was used", () => {
    const keys = new HeldKeys();
    const releases: { ms: number; used: boolean }[] = [];
    const { action, calls } = recorded({ hold: { press: () => calls.push("press"), release: (held) => releases.push(held) } });

    keys.press(press("Space", 500), { action, step: 1 }, []);

    expect(keys.release("Space", 800)).toBe(true);
    expect(keys.release("KeyZ", 800)).toBe(false);
    expect(calls).toEqual(["press"]);
    expect(releases).toEqual([{ ms: 300, used: false }]);
  });

  it("gives back everything held, without switching, when the window loses focus", () => {
    const keys = new HeldKeys();
    const mode = momentary();
    const releases: { ms: number; used: boolean }[] = [];
    const pan = recorded({ hold: { press: () => {}, release: (held) => releases.push(held) } });

    keys.press(press("Digit1"), { action: mode.action, step: 1 }, []);
    keys.press(press("Space"), { action: pan.action, step: 1 }, []);
    keys.releaseAll(50);
    keys.release("Digit1", 60);

    expect(mode.calls).toEqual(["borrow", "giveBack"]);
    expect(releases).toEqual([{ ms: 50, used: true }]);
  });
});
