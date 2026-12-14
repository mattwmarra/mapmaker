import type { Structure } from "$lib/map/document";

type Listener = (selection: StructureSelection) => void;

export interface Picked {
  structureId: string;
  // A room, or a door or window, of the structure, or neither when the structure as a whole is picked.
  roomId: string | null;
  openingId: string | null;
}

// The room, door or window first among items picked in Edit mode, so the structure editor can show it.
export function pickedFrom(structures: Structure[], ids: ReadonlySet<string>): Picked | null {
  for (const structure of structures) {
    const room = structure.rooms.find((r) => ids.has(r.id));
    if (room) return { structureId: structure.id, roomId: room.id, openingId: null };
    const opening = [...structure.doors, ...structure.windows].find((o) => ids.has(o.id));
    if (opening) return { structureId: structure.id, roomId: null, openingId: opening.id };
  }
  return null;
}

export class StructureSelection {
  picked: Picked | null = null;
  private listeners = new Set<Listener>();

  set(picked: Picked | null) {
    this.picked = picked;
    this.notify();
  }

  // Drops whatever no longer exists, such as after an undo, keeping the structure if only its room or opening went.
  retain(structures: Structure[]) {
    if (!this.picked) return;
    const { structureId, roomId, openingId } = this.picked;
    const structure = structures.find((s) => s.id === structureId);
    if (!structure) return this.set(null);
    const room = roomId && structure.rooms.some((r) => r.id === roomId) ? roomId : null;
    const openings = [...structure.doors, ...structure.windows];
    const opening = openingId && openings.some((o) => o.id === openingId) ? openingId : null;
    if (room !== roomId || opening !== openingId) this.set({ structureId, roomId: room, openingId: opening });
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
