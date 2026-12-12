import { message } from "@tauri-apps/plugin-dialog";
import { createGroup, loadGroups, saveGroups, type AssetGroup } from "./groups";

export class GroupLibrary {
  groups = $state.raw<AssetGroup[]>([]);
  activeId = $state<string | null>(null);
  active = $derived(this.groups.find((g) => g.id === this.activeId) ?? null);

  async load() {
    this.groups = await loadGroups();
  }

  add(name: string) {
    const group = createGroup(name);
    this.replace([...this.groups, group]);
    this.activeId = group.id;
  }

  update(group: AssetGroup) {
    this.replace(this.groups.map((g) => (g.id === group.id ? group : g)));
  }

  remove(id: string) {
    this.replace(this.groups.filter((g) => g.id !== id));
  }

  private replace(groups: AssetGroup[]) {
    this.groups = groups;
    saveGroups(groups).catch((e) => message(String(e), { title: "Could not save groups", kind: "error" }));
  }
}
