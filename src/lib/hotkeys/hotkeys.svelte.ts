import { actions } from "$lib/actions/actions.svelte";
import { message } from "$lib/ui/dialogs";
import { HeldKeys } from "./heldKeys";
import { chordOf, isMac, isModifier, isTextEntry, keyLabel, readLayout, type Layout } from "./keys";
import { actionFor, assign, clashes, effectiveKeys, loadKeymap, saveKeymap, type KeyChanges } from "./keymap";

// Turns key presses into actions for the page, and keeps the keys the user changed.
class Hotkeys {
  changes = $state.raw<KeyChanges>({});
  private layout = $state.raw<Layout | null>(null);
  private bindings = $derived(effectiveKeys(actions.all, this.changes, this.layout));
  private held = new HeldKeys();
  private loading: Promise<void> | null = null;

  load() {
    this.loading ??= Promise.all([loadKeymap(), this.readLayout()]).then(([changes]) => {
      this.changes = changes;
      // The user can switch keyboard layouts while the app is in the background.
      window.addEventListener("focus", () => this.readLayout());
    });
    return this.loading;
  }

  keys(id: string) {
    return this.bindings.find((b) => b.action.id === id)?.chords ?? [];
  }

  // The first key of an action as the user's keyboard shows it, or "" when it has none.
  label(id: string) {
    const chord = this.keys(id)[0];
    return chord ? this.chordLabel(chord) : "";
  }

  chordLabel(chord: string) {
    return keyLabel(chord, this.layout, isMac);
  }

  title(text: string, id: string) {
    const label = this.label(id);
    return label ? `${text} (${label})` : text;
  }

  // Runs even when the event is already defaultPrevented, because +layout.svelte stops the webview's own Ctrl+G and
  // the like before they get here.
  keydown(event: KeyboardEvent, scopes: string[]) {
    if (event.isComposing) return;
    const chord = chordOf(event, isMac);
    // Modifiers are still tracked while typing or in a dialog, so a hold never misses its key-up.
    const busy = isTextEntry(document.activeElement) || document.querySelector('[aria-modal="true"]') !== null;
    if (busy && !isModifier(chord)) return;
    const found = actionFor(this.bindings, chord, scopes);
    const key = { chord, code: event.code, repeat: event.repeat, time: event.timeStamp };
    if (this.held.press(key, found, actions.all)) event.preventDefault();
  }

  // A focused button clicks on Space's key-up, so letting go after panning would press it again.
  keyup(event: KeyboardEvent) {
    if (this.held.release(event.code, event.timeStamp)) event.preventDefault();
  }

  // Called on a pointer press, which makes any key held at the time a hold rather than a tap.
  used() {
    this.held.used();
  }

  releaseAll() {
    this.held.releaseAll(performance.now());
  }

  // The actions that lose the chord if it goes to this one.
  clashes(id: string, chord: string) {
    return clashes(this.bindings, actions.get(id)!, chord);
  }

  setKeys(id: string, chords: string[]) {
    this.save(assign(actions.all, this.changes, actions.get(id)!, chords));
  }

  reset(id: string) {
    this.save(Object.fromEntries(Object.entries(this.changes).filter(([changed]) => changed !== id)));
  }

  resetAll() {
    this.save({});
  }

  private async readLayout() {
    this.layout = await readLayout();
  }

  private save(changes: KeyChanges) {
    this.changes = changes;
    saveKeymap(changes).catch((e) => message(String(e), { title: "Could not save shortcuts", kind: "error" }));
  }
}

export const hotkeys = new Hotkeys();
