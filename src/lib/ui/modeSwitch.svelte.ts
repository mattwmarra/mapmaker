import type { Mode } from "./modes";

// The chosen mode, and the modes borrowed on top of it while their keys are held, such as Edit while Ctrl is down.
// Borrowing never changes the chosen mode, so letting go always lands back where the builder was.
export class ModeSwitch {
  mode = $state<Mode>("place");
  // Most recent last.
  borrowed = $state<Mode[]>([]);
  // What Tab leaves Edit mode for, and ` goes back to.
  previous: Mode = "place";
  readonly active = $derived<Mode>(this.borrowed.at(-1) ?? this.mode);

  // follow moves to a layer the mode can work on, which only switching for good does.
  constructor(private follow: (mode: Mode) => void) {}

  // Ends every borrow first, so the layer it follows from is the chosen one.
  choose(next: Mode) {
    this.borrowed = [];
    this.follow(next);
    this.set(next);
  }

  // Changes mode without following, for when the layer was chosen first.
  set(next: Mode) {
    if (next !== this.mode) this.previous = this.mode;
    this.mode = next;
  }

  borrow(next: Mode) {
    if (next !== this.active) this.borrowed = [...this.borrowed, next];
  }

  giveBack(lent: Mode) {
    const at = this.borrowed.lastIndexOf(lent);
    if (at !== -1) this.borrowed = this.borrowed.filter((_, i) => i !== at);
  }
}
