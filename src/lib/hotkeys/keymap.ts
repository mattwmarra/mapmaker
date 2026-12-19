import { invoke } from "@tauri-apps/api/core";
import { overlaps, offered, type Action } from "$lib/actions/action";
import { followCharacter, withShift, type Layout } from "./keys";

// The keys the user changed, by action id. An empty list leaves the action without a key.
export type KeyChanges = Record<string, string[]>;

export const loadKeymap = () => invoke<KeyChanges>("keymap");

export const saveKeymap = (changes: KeyChanges) => invoke<void>("save_keymap", { changes });

export interface Binding {
  action: Action;
  chords: string[];
}

// How long a mode key can be held and still count as a tap that switches modes for good.
export const SPRING_MS = 400;

// An action with tools also takes Shift with each of its keys, to step back through them.
const claimed = (action: Action, chord: string) => (action.tools ? [chord, withShift(chord)] : [chord]);

function collide(a: Action, aChord: string, b: Action, bChord: string) {
  return overlaps(a, b) && claimed(a, aChord).some((c) => claimed(b, bChord).includes(c));
}

// A changed action uses exactly its saved keys. The rest use their defaults, moved to follow the character on the user's
// layout, less any default the user has since given to an action it would collide with.
export function effectiveKeys(actions: Action[], changes: KeyChanges, layout: Layout | null): Binding[] {
  const changed = actions.filter((a) => changes[a.id]);
  return actions.map((action) => {
    if (changes[action.id]) return { action, chords: changes[action.id] };
    const defaults = (action.keys ?? []).map((k) => followCharacter(k, layout));
    const taken = (chord: string) =>
      changed.some((other) => changes[other.id].some((c) => collide(action, chord, other, c)));
    return { action, chords: defaults.filter((d) => !taken(d)) };
  });
}

// The actions that would lose a key, or collide with it, if the chord went to this one.
export function clashes(bindings: Binding[], action: Action, chord: string) {
  return bindings
    .filter((b) => b.action !== action && b.chords.some((c) => collide(action, chord, b.action, c)))
    .map((b) => b.action);
}

// Gives the action exactly these keys, taking each from any changed action it would collide with. Defaults need no
// change, since `effectiveKeys` already drops a default the user gave elsewhere, and resetting this action returns it.
export function assign(actions: Action[], changes: KeyChanges, action: Action, chords: string[]): KeyChanges {
  const kept = Object.entries(changes).map(([id, theirs]): [string, string[]] => {
    const other = actions.find((a) => a.id === id);
    if (!other || other === action) return [id, theirs];
    return [id, theirs.filter((c) => !chords.some((chord) => collide(action, chord, other, c)))];
  });
  return { ...Object.fromEntries(kept), [action.id]: chords };
}

// The action a key press runs in the active scopes, and which way it steps through the action's tools.
export function actionFor(bindings: Binding[], chord: string, scopes: string[]) {
  const here = bindings.filter((b) => offered(b.action, scopes));
  const direct = here.find((b) => b.chords.includes(chord));
  if (direct) return { action: direct.action, step: 1 as const };
  const back = here.find((b) => b.action.tools && b.chords.some((c) => withShift(c) === chord));
  return back && { action: back.action, step: -1 as const };
}

// A mode key let go after a quick tap switches modes for good. Held longer, or used while held, it was only borrowed.
// A modifier held alone always gives back, since Ctrl is pressed for Ctrl+click as often as for itself.
export function onRelease({ ms, used, modifier }: { ms: number; used: boolean; modifier: boolean }) {
  return modifier || used || ms > SPRING_MS ? "giveBack" : "switch";
}
