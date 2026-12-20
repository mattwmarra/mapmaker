import { message } from "$lib/ui/dialogs";
import { createGroup, loadGroups, moveGroup, saveGroups, subtree, type AssetGroup, type DropPlace } from "./groups";

export class GroupLibrary {
  groups = $state.raw<AssetGroup[]>([]);
  activeId = $state<string | null>(null);
  active = $derived(this.groups.find((g) => g.id === this.activeId) ?? null);
  // Saves run one after another, so an older list never lands after a newer one.
  private saving: Promise<unknown> = Promise.resolve();

  async load() {
    this.groups = await loadGroups();
  }

  add(paths: string[], parentId: string | null = null) {
    const group = createGroup(`Asset Group ${this.groups.length + 1}`, paths, parentId);
    this.replace([...this.groups, group]);
    this.activeId = group.id;
    return group;
  }

  addAll(groups: AssetGroup[]) {
    this.replace([...this.groups, ...groups]);
  }

  move(id: string, targetId: string | null, place: DropPlace) {
    this.replace(moveGroup(this.groups, id, targetId, place));
  }

  update(group: AssetGroup) {
    this.replace(this.groups.map((g) => (g.id === group.id ? group : g)));
  }

  remove(id: string) {
    const removed = subtree(this.groups, id);
    this.replace(this.groups.filter((g) => !removed.includes(g)));
  }

  private replace(groups: AssetGroup[]) {
    this.groups = groups;
    this.saving = this.saving
      .then(() => saveGroups(groups))
      .catch((e) => message(String(e), { title: "Could not save asset groups", kind: "error" }));
  }
}
