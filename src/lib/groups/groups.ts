import { invoke } from "@tauri-apps/api/core";
import { sourceFor, type Pick } from "$lib/assets/pick";
import type { Source } from "$lib/assets/library";
import { newId } from "$lib/map/document";

export interface GroupMember {
  path: string;
  weight: number;
}

export interface AssetGroup {
  id: string;
  name: string;
  members: GroupMember[];
}

export const loadGroups = () => invoke<AssetGroup[]>("asset_groups");

export const saveGroups = (groups: AssetGroup[]) => invoke<void>("save_asset_groups", { groups });

export function createGroup(name: string, paths: string[]): AssetGroup {
  return { id: newId(), name, members: paths.map((path) => ({ path, weight: 1 })) };
}

export function toggleMember(group: AssetGroup, path: string): AssetGroup {
  const members = group.members.some((m) => m.path === path)
    ? group.members.filter((m) => m.path !== path)
    : [...group.members, { path, weight: 1 }];
  return { ...group, members };
}

export function setWeight(group: AssetGroup, path: string, weight: number): AssetGroup {
  return { ...group, members: group.members.map((m) => (m.path === path ? { ...m, weight } : m)) };
}

// Members whose library folder was removed are left out, since there is no telling what size they were drawn at.
export function groupPick(group: AssetGroup, sources: Source[]): Pick {
  const assets = group.members.flatMap((m) => {
    const source = sourceFor(m.path, sources);
    return source ? [{ path: m.path, pixelsPerCell: source.pixelsPerCell, weight: m.weight }] : [];
  });
  return { groupId: group.id, assets };
}
