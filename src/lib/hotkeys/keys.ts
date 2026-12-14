// A chord is the modifiers in the order Ctrl, Alt, Shift, then the KeyboardEvent.code of the key, such as
// "Ctrl+Shift+KeyZ". A modifier pressed on its own is just its name, such as "Ctrl".

// The character each key types, by the code of the key it sits on.
export type Layout = ReadonlyMap<string, string>;

export const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);

const modifierKeys: Record<string, string> = {
  ControlLeft: "Ctrl",
  ControlRight: "Ctrl",
  AltLeft: "Alt",
  AltRight: "Alt",
  ShiftLeft: "Shift",
  ShiftRight: "Shift",
  MetaLeft: "Meta",
  MetaRight: "Meta",
};

// Cmd does on a Mac what Ctrl does everywhere else, so one chord covers both.
const macModifiers: Record<string, string> = { ...modifierKeys, MetaLeft: "Ctrl", MetaRight: "Ctrl" };

export function chordOf(event: KeyboardEvent, mac: boolean) {
  const modifier = (mac ? macModifiers : modifierKeys)[event.code];
  if (modifier) return modifier;
  const ctrl = event.ctrlKey || (mac && event.metaKey);
  return [ctrl && "Ctrl", event.altKey && "Alt", event.shiftKey && "Shift", event.code].filter(Boolean).join("+");
}

export const isModifier = (chord: string) => Object.values(modifierKeys).includes(chord);

export function withShift(chord: string) {
  const parts = chord.split("+");
  if (parts.includes("Shift")) return chord;
  return [...parts.slice(0, -1), "Shift", parts[parts.length - 1]].join("+");
}

const usRows = [
  ["`1234567890-=", ["Backquote", ...digits(), "Minus", "Equal"]],
  ["qwertyuiop[]\\", [...letterKeys("QWERTYUIOP"), "BracketLeft", "BracketRight", "Backslash"]],
  ["asdfghjkl;'", [...letterKeys("ASDFGHJKL"), "Semicolon", "Quote"]],
  ["zxcvbnm,./", [...letterKeys("ZXCVBNM"), "Comma", "Period", "Slash"]],
] as const;

function digits() {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => `Digit${d}`);
}

function letterKeys(letters: string) {
  return [...letters].map((l) => `Key${l}`);
}

// What each key types on a US keyboard, for when the webview cannot read the user's layout.
export const usLayout: Layout = new Map(usRows.flatMap(([chars, codes]) => codes.map((code, i) => [code, chars[i]])));

const keyNames: Record<string, string> = {
  Space: "Space",
  Tab: "Tab",
  Escape: "Esc",
  Delete: "Del",
  Enter: "Enter",
  Backspace: "Backspace",
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  NumpadAdd: "Num +",
  NumpadSubtract: "Num -",
  NumpadMultiply: "Num *",
  NumpadDivide: "Num /",
  NumpadDecimal: "Num .",
  NumpadEnter: "Num Enter",
};

const modifierNames: Record<string, string> = { Ctrl: "Ctrl", Alt: "Alt", Shift: "Shift", Meta: "Win" };
const macModifierNames: Record<string, string> = { Ctrl: "⌘", Alt: "⌥", Shift: "⇧" };

function keyName(code: string, layout: Layout | null) {
  const numpadDigit = /^Numpad(\d)$/.exec(code);
  if (numpadDigit) return `Num ${numpadDigit[1]}`;
  const character = (layout ?? usLayout).get(code) ?? usLayout.get(code);
  if (!character) return keyNames[code] ?? code;
  // "ß" capitalizes to "SS", which would read as two keys.
  const upper = character.toUpperCase();
  return upper.length === 1 ? upper : character;
}

// Names a chord the way it reads on the user's keyboard, such as "Ctrl+Shift+Z", or "⇧⌘Z" on a Mac.
export function keyLabel(chord: string, layout: Layout | null, mac: boolean) {
  const parts = chord.split("+");
  const key = parts[parts.length - 1];
  const names = mac ? macModifierNames : modifierNames;
  if (names[key]) return names[key];
  const modifiers = parts.slice(0, -1);
  if (!mac) return [...modifiers.map((m) => names[m]), keyName(key, layout)].join("+");
  // Mac menus list modifiers as Option, Shift, Command.
  const macOrder = ["Alt", "Shift", "Ctrl"].filter((m) => modifiers.includes(m));
  return macOrder.map((m) => names[m]).join("") + keyName(key, layout);
}

// Ctrl shortcuts are remembered by their letter, as Ctrl+Z is undo wherever Z is, so a default moves to whichever key
// types the US key's character on the user's layout. Keys without Ctrl stay put, since they are picked for where they sit.
export function followCharacter(chord: string, layout: Layout | null) {
  if (!layout || !chord.startsWith("Ctrl+")) return chord;
  const parts = chord.split("+");
  const code = parts[parts.length - 1];
  const character = usLayout.get(code);
  if (!character || layout.get(code) === character) return chord;
  const moved = [...layout].find(([, c]) => c === character)?.[0];
  return moved ? [...parts.slice(0, -1), moved].join("+") : chord;
}

// The Keyboard API is in WebView2 but not in TypeScript's DOM lib.
interface Keyboard {
  getLayoutMap(): Promise<Iterable<[string, string]>>;
}

export async function readLayout(): Promise<Layout | null> {
  const keyboard = (navigator as Navigator & { keyboard?: Keyboard }).keyboard;
  return keyboard ? new Map(await keyboard.getLayoutMap()) : null;
}

const typedInputs = new Set(["text", "search", "email", "url", "tel", "password", "number", "date", "time"]);

// Where a key press belongs to the field rather than a shortcut. A read-only input, as a NumberField is until clicked,
// takes no typing, and neither do checkboxes or color inputs.
export function isTextEntry(element: Element | null) {
  if (!element) return false;
  if (element.tagName === "TEXTAREA" || element.tagName === "SELECT") return true;
  if (element.tagName === "INPUT") {
    const input = element as HTMLInputElement;
    return typedInputs.has(input.type) && !input.readOnly;
  }
  return (element as HTMLElement).isContentEditable;
}
