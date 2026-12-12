import type { PackTag, PackTags } from "$lib/assets/library";
import { createGroup, type AssetGroup } from "./groups";

// Each tag goes under a group for the first set that holds it, and tags in no set go at the top level. Groups that
// already exist by name are reused, so importing again only fills in what is missing.
export function tagGroups(existing: AssetGroup[], sets: PackTags["sets"], tags: PackTag[]): AssetGroup[] {
  const added: AssetGroup[] = [];
  const named = (parentId: string | null, name: string) =>
    [...existing, ...added].find((g) => g.parentId === parentId && g.name === name);
  const addTag = (tag: PackTag, parentId: string | null) => {
    if (!named(parentId, tag.name)) added.push(createGroup(tag.name, tag.paths, parentId));
  };

  const placed: string[] = [];
  for (const set of sets) {
    const inSet = tags.filter((t) => set.tags.includes(t.name) && !placed.includes(t.name));
    if (inSet.length === 0) continue;
    let parent = named(null, set.name);
    if (!parent) {
      parent = createGroup(set.name, []);
      added.push(parent);
    }
    for (const tag of inSet) addTag(tag, parent.id);
    placed.push(...inSet.map((t) => t.name));
  }
  for (const tag of tags) {
    if (!placed.includes(tag.name)) addTag(tag, null);
  }
  return added;
}
