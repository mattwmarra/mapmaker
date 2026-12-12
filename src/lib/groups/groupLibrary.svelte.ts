import { message } from "@tauri-apps/plugin-dialog";
import { createGroup, loadGroups, saveGroups, type AssetGroup } from "./groups";

export class GroupLibrary {
  groups = $state.raw<AssetGroup[]>([]);
  activeId = $state<string | null>(null);
  active = $derived(this.groups.find((g) => g.id === this.activeId) ?? null);

  async load() {
    this.groups = await loadGroups();
  }

  add(paths: string[]) {
    const group = createGroup(`Asset Group ${this.groups.length + 1}`, paths);
    this.replace([...this.groups, group]);
    this.activeId = group.id;
    return group;
  }

  // Groups whose names are taken are skipped, so importing the same tags twice adds nothing.
  addNamed(named: { name: string; paths: string[] }[]) {
    const added = named
      .filter((n) => !this.groups.some((g) => g.name === n.name))
      .map((n) => createGroup(n.name, n.paths));
    this.replace([...this.groups, ...added]);
    return added.length;
  }

  update(group: AssetGroup) {
    this.replace(this.groups.map((g) => (g.id === group.id ? group : g)));
  }

  remove(id: string) {
    this.replace(this.groups.filter((g) => g.id !== id));
  }

  private replace(groups: AssetGroup[]) {
    this.groups = groups;
    saveGroups(groups).catch((e) => message(String(e), { title: "Could not save asset groups", kind: "error" }));
  }
}
