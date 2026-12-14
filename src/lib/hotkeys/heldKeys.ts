import { steppedTool, type Action } from "$lib/actions/action";
import { isModifier } from "./keys";
import { onRelease } from "./keymap";

export interface KeyPress {
  chord: string;
  code: string;
  repeat: boolean;
  // The event's timeStamp, to time how long a key is held.
  time: number;
}

interface Held {
  since: number;
  used: boolean;
  release: (ms: number, used: boolean) => void;
}

// Keys held down for a momentary or hold action, by physical key, so letting go ends the right one whatever modifiers
// changed in the meantime.
export class HeldKeys {
  private held = new Map<string, Held>();

  // Returns whether the press went to an action, so the page can keep the browser from acting on it too.
  press(key: KeyPress, found: { action: Action; step: 1 | -1 } | undefined, actions: Action[]) {
    const again = this.held.has(key.code);
    if (!again) this.used();
    if (!found) return false;
    const { action, step } = found;
    if (again || (key.repeat && !action.repeat)) return true;
    if (action.tools && action.active?.()) {
      steppedTool(action, actions, step)?.run();
    } else if (action.momentary) {
      const { borrow, giveBack } = action.momentary;
      const modifier = isModifier(key.chord);
      borrow();
      this.hold(key, (ms, used) => (onRelease({ ms, used, modifier }) === "switch" ? action.run() : giveBack()));
    } else if (action.hold) {
      const { press, release } = action.hold;
      press();
      this.hold(key, (ms, used) => release({ ms, used }));
    } else {
      action.run();
    }
    return true;
  }

  // Returns whether the key was held for an action, so the page can keep the browser from acting on its key-up too.
  release(code: string, time: number) {
    const held = this.held.get(code);
    if (!held) return false;
    this.held.delete(code);
    held.release(time - held.since, held.used);
    return true;
  }

  // A pointer press or another key while a key is held makes it a hold rather than a tap.
  used() {
    for (const held of this.held.values()) held.used = true;
  }

  // The window lost focus, so no key-up is coming. Everything counts as used, so a borrowed mode is given back rather
  // than switched to.
  releaseAll(time: number) {
    this.used();
    for (const code of [...this.held.keys()]) this.release(code, time);
  }

  private hold(key: KeyPress, release: Held["release"]) {
    this.held.set(key.code, { since: key.time, used: false, release });
  }
}
