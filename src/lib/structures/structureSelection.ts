import type { Structure } from "$lib/map/document";

type Listener = (selection: StructureSelection) => void;

export interface Picked {
  structureId: string;
  // A room or a door of the structure, or neither when the structure as a whole is picked.
  roomId: string | null;
  doorId: string | null;
}

export class StructureSelection {
  picked: Picked | null = null;
  private listeners = new Set<Listener>();

  set(picked: Picked | null) {
    this.picked = picked;
    this.notify();
  }

  // Drops whatever no longer exists, such as after an undo, keeping the structure if only its room or door went.
  retain(structures: Structure[]) {
    if (!this.picked) return;
    const { structureId, roomId, doorId } = this.picked;
    const structure = structures.find((s) => s.id === structureId);
    if (!structure) return this.set(null);
    const room = roomId && structure.rooms.some((r) => r.id === roomId) ? roomId : null;
    const door = doorId && structure.doors.some((d) => d.id === doorId) ? doorId : null;
    if (room !== roomId || door !== doorId) this.set({ structureId, roomId: room, doorId: door });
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
