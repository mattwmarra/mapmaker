import type { MenuItem } from "$lib/ui/menu";

// Something the user can do from a key, a menu, the pie or the palette. Not called a command, because commands are the
// undoable map edits in map/commands.ts.
export interface Action {
  // Saved in keymap.json, so an id never changes once released.
  id: string;
  label: string;
  description?: string;
  // SVG path data on a 16 by 16 grid.
  icon?: string;
  // The editor section, such as "Modes" or "Structure".
  group: string;
  // Where its keys work: "global", a mode, or part of one such as "structure.floor" or "place.placing".
  scopes: string[];
  // Default chords, such as "Digit1", "Shift+Tab" or "Ctrl+KeyZ".
  keys?: string[];
  run: () => void;
  // It is the current mode or tool.
  active?: () => boolean;
  enabled?: () => boolean;
  // Ids of the tool actions that pressing its key again while it is active steps through, and Shift+key steps back.
  tools?: string[];
  // A tap runs it, while holding the key borrows it until the key comes up, as Ctrl borrows Edit mode.
  momentary?: { borrow: () => void; giveBack: () => void };
  // Acts only while the key is down, as Space pans.
  hold?: { press: () => void; release: (held: { ms: number; used: boolean }) => void };
  // Holding the key repeats it, as for undo, nudges and brush size.
  repeat?: boolean;
}

// Scopes are dot-separated, so "structure.floor" sits inside "structure", and "global" contains everything.
function scopesOverlap(a: string, b: string) {
  return a === "global" || b === "global" || a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);
}

// Two actions can be reached at the same time somewhere, so they cannot share a key.
export const overlaps = (a: Action, b: Action) => a.scopes.some((s) => b.scopes.some((t) => scopesOverlap(s, t)));

// The page lists every active scope, from "global" down to the current tool, so a match is exact.
export function offered(action: Action, scopes: string[]) {
  return action.scopes.some((s) => scopes.includes(s)) && (action.enabled?.() ?? true);
}

// The tool after the active one, or before it going back, wrapping at the ends. With none active it starts from the end
// it is heading away from.
export function steppedTool(action: Action, actions: Action[], step: 1 | -1) {
  const tools = (action.tools ?? []).flatMap((id) => actions.filter((a) => a.id === id && (a.enabled?.() ?? true)));
  const at = tools.findIndex((t) => t.active?.());
  if (at === -1) return tools.at(step === 1 ? 0 : -1);
  return tools[(at + step + tools.length) % tools.length];
}

export function menuItem(action: Action): MenuItem {
  return {
    label: action.label,
    shortcutId: action.id,
    disabled: !(action.enabled?.() ?? true),
    checked: action.active?.(),
    action: action.run,
  };
}
