// Views of a map's items kept by id across syncs, so an edit touches only what it changed and an item moved to another
// layer keeps its view. A sync takes the views of the items it shows, and any view left untaken belongs to an item
// gone from the map.
export class ItemViews<V extends { destroy(): void }> {
  private views = new Map<string, V>();
  private taken = new Set<string>();

  take(id: string, create: () => V) {
    this.taken.add(id);
    let view = this.views.get(id);
    if (!view) {
      view = create();
      this.views.set(id, view);
    }
    return view;
  }

  get(id: string) {
    return this.views.get(id);
  }

  values() {
    return this.views.values();
  }

  dropUntaken() {
    for (const [id, view] of this.views) {
      if (this.taken.has(id)) continue;
      view.destroy();
      this.views.delete(id);
    }
    this.taken.clear();
  }
}
