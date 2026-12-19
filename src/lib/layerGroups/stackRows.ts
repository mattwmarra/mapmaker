import type { Command } from "$lib/map/commands";
import { groupOf, type Layer, type LayerGroup, type MapDocument } from "$lib/map/document";
import { placeGroup, placeLayer } from "./groupCommands";

// The layer panel's rows, top of the stack first. A group's row comes just above its layers, which are left out while
// the group is closed. Members run bottom to top, like the map's layers.
export type StackRow =
  | { kind: "layer"; layer: Layer; grouped: boolean }
  | { kind: "group"; group: LayerGroup; members: Layer[] };

export const rowId = (row: StackRow) => (row.kind === "layer" ? row.layer.id : row.group.id);

export function stackRows(map: MapDocument, closed: ReadonlySet<string>): StackRow[] {
  const rows: StackRow[] = [];
  for (const layer of map.layers.toReversed()) {
    const group = groupOf(map, layer);
    if (group && !rows.some((r) => r.kind === "group" && r.group === group)) {
      rows.push({ kind: "group", group, members: map.layers.filter((l) => l.group === group.id) });
    }
    if (!group || !closed.has(group.id)) rows.push({ kind: "layer", layer, grouped: group !== null });
  }
  return rows;
}

// What dropping one row on another does. A row lands above its target when dragged up the stack and below it when
// dragged down. Just above a group's row is outside the group, and just below it is the group's top.
export function dropOnRow(rows: StackRow[], from: StackRow, to: StackRow): Command | null {
  if (from === to) return null;
  const up = rows.indexOf(to) < rows.indexOf(from);
  if (from.kind === "layer") {
    if (to.kind === "group") return placeLayer(from.layer.id, to.members.at(-1)!.id, true, up ? null : to.group.id);
    return placeLayer(from.layer.id, to.layer.id, up, to.layer.group);
  }
  const target = to.kind === "group" ? to.group.id : to.layer.group;
  if (target === from.group.id) return null;
  // Groups never nest, so a group dropped on another group's layer lands beside that whole group.
  const members = rows.find((r) => r.kind === "group" && r.group.id === target);
  if (members?.kind === "group") {
    return placeGroup(from.group.id, up ? members.members.at(-1)!.id : members.members[0].id, up);
  }
  return to.kind === "layer" ? placeGroup(from.group.id, to.layer.id, up) : null;
}
