import type { MapDocument } from "$lib/map/document";

type Listener = (selection: Selection) => void;

// Lives outside the edit tool, so a selection made while holding Ctrl is still there next time.
export class Selection {
  ids: ReadonlySet<string> = new Set();
  private listeners = new Set<Listener>();

  set(ids: Iterable<string>) {
    this.ids = new Set(ids);
    this.notify();
  }

  toggle(id: string) {
    const next = new Set(this.ids);
    if (!next.delete(id)) next.add(id);
    this.set(next);
  }

  // Drops ids whose stamps no longer exist, such as after undoing a placement.
  retain(live: ReadonlySet<string>) {
    if ([...this.ids].every((id) => live.has(id))) return;
    this.set([...this.ids].filter((id) => live.has(id)));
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

// From every stamp layer, since selecting all of one asset can reach past the layer being edited.
export function selectedStamps(map: MapDocument, ids: ReadonlySet<string>) {
  return map.layers.flatMap((l) => (l.kind === "stamps" ? l.stamps.filter((s) => ids.has(s.id)) : []));
}
