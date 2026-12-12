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
  parentId: string | null;
  members: GroupMember[];
}

// An open group lists its sub-groups, then a row of its own members, the way folders come before files.
export interface GroupRow {
  kind: "group" | "members";
  group: AssetGroup;
  depth: number;
}

export type DropPlace = "before" | "after" | "inside";

export const loadGroups = () => invoke<AssetGroup[]>("asset_groups");

export const saveGroups = (groups: AssetGroup[]) => invoke<void>("save_asset_groups", { groups });

export function createGroup(name: string, paths: string[], parentId: string | null = null): AssetGroup {
  return { id: newId(), name, parentId, members: paths.map((path) => ({ path, weight: 1 })) };
}

// The group and everything beneath it.
export function subtree(groups: AssetGroup[], id: string): AssetGroup[] {
  const group = groups.find((g) => g.id === id);
  if (!group) return [];
  return [group, ...groups.filter((g) => g.parentId === id).flatMap((child) => subtree(groups, child.id))];
}

// Rows in tree order, with the contents of collapsed groups left out.
export function groupRows(groups: AssetGroup[], expanded: Set<string>, parentId: string | null = null, depth = 0): GroupRow[] {
  return groups
    .filter((g) => g.parentId === parentId)
    .flatMap((group): GroupRow[] => {
      const row = { kind: "group" as const, group, depth };
      if (!expanded.has(group.id)) return [row];
      return [row, ...groupRows(groups, expanded, group.id, depth + 1), { kind: "members", group, depth: depth + 1 }];
    });
}

// Siblings keep the order they have in the list, so a move is a matter of where the group lands in it.
// Dropping a group into itself or its own sub-groups changes nothing.
export function moveGroup(groups: AssetGroup[], id: string, targetId: string | null, place: DropPlace): AssetGroup[] {
  const group = groups.find((g) => g.id === id);
  if (!group || (targetId && subtree(groups, id).some((g) => g.id === targetId))) return groups;
  const rest = groups.filter((g) => g.id !== id);
  const target = rest.find((g) => g.id === targetId);
  if (!target || place === "inside") return [...rest, { ...group, parentId: target?.id ?? null }];
  const at = rest.indexOf(target) + (place === "after" ? 1 : 0);
  return [...rest.slice(0, at), { ...group, parentId: target.parentId }, ...rest.slice(at)];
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

// A group places from its own members and those of every group beneath it. Members whose library folder was
// removed are left out, since there is no telling what size they were drawn at.
export function groupPick(group: AssetGroup, groups: AssetGroup[], sources: Source[]): Pick {
  const assets = subtree(groups, group.id).flatMap((g) => g.members).flatMap((m) => {
    const source = sourceFor(m.path, sources);
    return source ? [{ path: m.path, pixelsPerCell: source.pixelsPerCell, weight: m.weight }] : [];
  });
  return { groupId: group.id, assets };
}
