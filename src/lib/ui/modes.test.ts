import { describe, expect, it } from "vitest";
import { HeldKeys } from "$lib/hotkeys/heldKeys";
import { modeActions, type Mode } from "./modes";

// A page with a chosen mode, a borrowed stack and a previous mode, as +page.svelte keeps them.
function page(start: Mode) {
  const state = { mode: start, previous: "place" as Mode, borrowed: [] as Mode[] };
  const active = () => state.borrowed.at(-1) ?? state.mode;
  const actions = modeActions(
    {
      mode: () => state.mode,
      active,
      previous: () => state.previous,
      choose: (next) => {
        state.borrowed = [];
        if (next !== state.mode) state.previous = state.mode;
        state.mode = next;
      },
      borrow: (next) => state.borrowed.push(next),
      giveBack: (lent) => state.borrowed.splice(state.borrowed.lastIndexOf(lent), 1),
    },
    {},
  );
  const keys = new HeldKeys();
  const action = (id: string) => actions.find((a) => a.id === id)!;
  const press = (code: string, id: string, time = 0) =>
    keys.press({ chord: code, code, repeat: false, time }, { action: action(id), step: 1 }, actions);
  const release = (code: string, time: number) => keys.release(code, time);
  return { state, active, action, press, release };
}

describe("mode actions", () => {
  it("puts Place, Scatter, Paint, Structure and Light on 1 to 5", () => {
    const { action } = page("place");

    expect(["place", "scatter", "paint", "structure", "light"].map((m) => action(`mode.${m}`).keys)).toEqual([
      ["Digit1"],
      ["Digit2"],
      ["Digit3"],
      ["Digit4"],
      ["Digit5"],
    ]);
  });

  it("switches for good on a tap of a mode key", () => {
    const { state, press, release } = page("place");

    press("Digit3", "mode.paint", 1000);
    release("Digit3", 1100);

    expect(state).toMatchObject({ mode: "paint", previous: "place", borrowed: [] });
  });

  it("borrows a mode while its key is held, without changing the chosen one", () => {
    const { state, active, press, release } = page("place");

    press("Digit5", "mode.light", 1000);
    expect(active()).toBe("light");
    release("Digit5", 2000);

    expect(state).toMatchObject({ mode: "place", borrowed: [] });
  });

  it("toggles Edit with Tab, back to the mode it came from", () => {
    const { state, action } = page("structure");

    action("mode.edit").run();
    expect(state.mode).toBe("edit");
    action("mode.edit").run();

    expect(state.mode).toBe("structure");
  });

  it("goes back to the previous mode", () => {
    const { state, action } = page("place");

    action("mode.light").run();
    action("mode.previous").run();

    expect(state.mode).toBe("place");
  });

  it("borrows Edit on Ctrl only while placing or scattering", () => {
    expect(page("scatter").action("mode.borrowEdit").enabled?.()).toBe(true);
    expect(page("paint").action("mode.borrowEdit").enabled?.()).toBe(false);
  });
});
