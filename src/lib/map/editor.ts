import type { Command } from "./commands";
import type { MapDocument } from "./document";

type Listener = (editor: Editor) => void;

// Implements the Svelte store contract, so components can read `$editor` without the map itself becoming reactive state.
export class Editor {
  map: MapDocument;
  path: string | null = null;
  private done: Command[] = [];
  private undone: Command[] = [];
  private savedAt: Command | undefined;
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
    command.apply(this.map);
    this.done.push(command);
    this.undone = [];
    this.notify();
  }

  undo() {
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

  open(map: MapDocument, path: string) {
    this.map = map;
    this.path = path;
    this.done = [];
    this.undone = [];
    this.savedAt = undefined;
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
