import type { Command } from "./commands";
import type { MapDocument } from "./document";

type Listener = (editor: Editor) => void;

// Implements the Svelte store contract, so components can read `$editor` without the map itself becoming reactive state.
export class Editor {
  map: MapDocument;
  path: string | null = null;
  private done: Command[] = [];
  private undone: Command[] = [];
  // Null when the map has changes no save holds, such as one restored after a crash.
  private savedAt: Command | undefined | null;
  private previewing: Command | null = null;
  private listeners = new Set<Listener>();

  constructor(map: MapDocument) {
    this.map = map;
  }

  get canUndo() {
    return this.done.length > 0;
  }

  get canRedo() {
    return this.undone.length > 0;
  }

  get isDirty() {
    return this.done.at(-1) !== this.savedAt;
  }

  run(command: Command) {
    this.cancelPreview();
    command.apply(this.map);
    this.done.push(command);
    this.undone = [];
    this.notify();
  }

  // A drag or scrub previews on every move, replacing its last preview, and lands as one undo step when committed.
  preview(command: Command) {
    this.previewing?.revert(this.map);
    command.apply(this.map);
    this.previewing = command;
    this.notify();
  }

  commitPreview() {
    if (!this.previewing) return;
    this.done.push(this.previewing);
    this.previewing = null;
    this.undone = [];
    this.notify();
  }

  cancelPreview() {
    if (!this.previewing) return;
    this.previewing.revert(this.map);
    this.previewing = null;
    this.notify();
  }

  undo() {
    this.cancelPreview();
    const command = this.done.pop();
    if (!command) return;
    command.revert(this.map);
    this.undone.push(command);
    this.notify();
  }

  redo() {
    const command = this.undone.pop();
    if (!command) return;
    command.apply(this.map);
    this.done.push(command);
    this.notify();
  }

  // A null path is a new map that has never been saved.
  open(map: MapDocument, path: string | null) {
    this.previewing = null;
    this.map = map;
    this.path = path;
    this.done = [];
    this.undone = [];
    this.savedAt = undefined;
    this.notify();
  }

  // Opens a map whose changes were never saved, so it counts as unsaved until it is.
  openUnsaved(map: MapDocument, path: string | null) {
    this.open(map, path);
    this.savedAt = null;
    this.notify();
  }

  markSaved(path: string) {
    this.path = path;
    this.savedAt = this.done.at(-1);
    this.notify();
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    listener(this);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const listener of this.listeners) listener(this);
  }
}
