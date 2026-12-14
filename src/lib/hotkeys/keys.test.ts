import { describe, expect, it } from "vitest";
import { chordOf, followCharacter, isModifier, isTextEntry, keyLabel, usLayout, withShift } from "./keys";
import { layouts } from "./layouts.fixture";

function press(code: string, modifiers: Partial<KeyboardEvent> = {}) {
  return { code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...modifiers } as KeyboardEvent;
}

describe("chordOf", () => {
  it("writes modifiers as Ctrl, Alt, Shift before the key's position", () => {
    expect(chordOf(press("KeyZ", { shiftKey: true, ctrlKey: true, altKey: true }), false)).toBe("Ctrl+Alt+Shift+KeyZ");
    expect(chordOf(press("Digit1"), false)).toBe("Digit1");
  });

  it("counts Cmd as Ctrl on a Mac only", () => {
    expect(chordOf(press("KeyS", { metaKey: true }), true)).toBe("Ctrl+KeyS");
    expect(chordOf(press("MetaLeft", { metaKey: true }), true)).toBe("Ctrl");
    expect(chordOf(press("KeyS", { metaKey: true }), false)).toBe("KeyS");
  });

  it("writes a modifier pressed alone as its name", () => {
    expect(chordOf(press("ControlLeft", { ctrlKey: true }), false)).toBe("Ctrl");
    expect(chordOf(press("ShiftRight", { shiftKey: true, ctrlKey: true }), false)).toBe("Shift");
    expect(isModifier("Ctrl")).toBe(true);
    expect(isModifier("Ctrl+KeyZ")).toBe(false);
  });
});

describe("withShift", () => {
  it("adds Shift in its place among the modifiers", () => {
    expect(withShift("Digit1")).toBe("Shift+Digit1");
    expect(withShift("Ctrl+KeyZ")).toBe("Ctrl+Shift+KeyZ");
    expect(withShift("Shift+Tab")).toBe("Shift+Tab");
  });
});

describe("keyLabel", () => {
  it("names keys by what they type on the user's layout", () => {
    expect(keyLabel("Ctrl+KeyQ", layouts.AZERTY, false)).toBe("Ctrl+A");
    expect(keyLabel("Minus", layouts.QWERTZ, false)).toBe("ß");
  });

  it("falls back to US names without a layout", () => {
    expect(keyLabel("Ctrl+Shift+KeyZ", null, false)).toBe("Ctrl+Shift+Z");
    expect(keyLabel("BracketLeft", null, false)).toBe("[");
  });

  it("names keys that type nothing", () => {
    expect(keyLabel("Shift+Tab", usLayout, false)).toBe("Shift+Tab");
    expect(keyLabel("Escape", usLayout, false)).toBe("Esc");
    expect(keyLabel("ArrowLeft", usLayout, false)).toBe("←");
    expect(keyLabel("Ctrl+Numpad0", usLayout, false)).toBe("Ctrl+Num 0");
    expect(keyLabel("Ctrl", usLayout, false)).toBe("Ctrl");
  });

  it("uses Mac symbols in Mac order", () => {
    expect(keyLabel("Ctrl+Shift+KeyS", usLayout, true)).toBe("⇧⌘S");
    expect(keyLabel("Ctrl", usLayout, true)).toBe("⌘");
  });
});

describe("followCharacter", () => {
  it("moves a Ctrl shortcut to the key that types its letter", () => {
    expect(followCharacter("Ctrl+KeyZ", layouts.AZERTY)).toBe("Ctrl+KeyW");
    expect(followCharacter("Ctrl+Shift+KeyZ", layouts.QWERTZ)).toBe("Ctrl+Shift+KeyY");
    expect(followCharacter("Ctrl+KeyS", layouts.Dvorak)).toBe("Ctrl+Semicolon");
  });

  it("leaves a Ctrl shortcut put when the layout has no such character", () => {
    expect(followCharacter("Ctrl+Digit0", layouts.AZERTY)).toBe("Ctrl+Digit0");
    expect(followCharacter("Ctrl+KeyZ", null)).toBe("Ctrl+KeyZ");
  });

  it("leaves single keys where they sit on every layout", () => {
    for (const layout of Object.values(layouts)) {
      expect(followCharacter("KeyQ", layout)).toBe("KeyQ");
      expect(followCharacter("Shift+KeyR", layout)).toBe("Shift+KeyR");
      expect(followCharacter("Ctrl", layout)).toBe("Ctrl");
    }
  });
});

describe("isTextEntry", () => {
  const input = (type: string, readOnly = false) => ({ tagName: "INPUT", type, readOnly }) as unknown as Element;
  const element = (tagName: string, isContentEditable = false) => ({ tagName, isContentEditable }) as unknown as Element;

  it("counts fields that take typing", () => {
    expect(isTextEntry(input("text"))).toBe(true);
    expect(isTextEntry(input("search"))).toBe(true);
    expect(isTextEntry(element("TEXTAREA"))).toBe(true);
    expect(isTextEntry(element("SELECT"))).toBe(true);
    expect(isTextEntry(element("DIV", true))).toBe(true);
  });

  it("leaves out checkboxes, color inputs and read-only number fields", () => {
    expect(isTextEntry(input("checkbox"))).toBe(false);
    expect(isTextEntry(input("color"))).toBe(false);
    expect(isTextEntry(input("text", true))).toBe(false);
    expect(isTextEntry(element("BUTTON"))).toBe(false);
    expect(isTextEntry(null)).toBe(false);
  });
});
