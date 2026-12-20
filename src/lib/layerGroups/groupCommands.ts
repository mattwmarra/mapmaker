import type { Command } from "$lib/map/commands";
import type { Layer, LayerGroup, MapDocument } from "$lib/map/document";

export type GroupProps = Omit<LayerGroup, "id">;

// Grouping and dragging move several layers at once, so these keep the whole stack and every layer's group, and put
// them back on undo. A group left with no layers goes.
function restack(change: (map: MapDocument) => void): Command {
  let previous: { layers: Layer[]; groups: LayerGroup[]; memberOf: (string | null)[] };
  return {
    apply: (map) => {
      previous = { layers: [...map.layers], groups: map.groups, memberOf: map.layers.map((l) => l.group) };
      change(map);
      map.groups = map.groups.filter((g) => map.layers.some((l) => l.group === g.id));
    },
    revert: (map) => {
      map.layers = previous.layers;
      map.groups = previous.groups;
      map.layers.forEach((l, i) => (l.group = previous.memberOf[i]));
    },
  };
}

// Puts the layers back in the stack just above or below the layer given.
function insertBy(map: MapDocument, layers: Layer[], besideId: string, above: boolean) {
  const at = map.layers.findIndex((l) => l.id === besideId);
  map.layers.splice(above ? at + 1 : at, 0, ...layers);
}

// The layer stays where it is, in a new group of its own.
export function groupLayer(layerId: string, group: LayerGroup): Command {
  return restack((map) => {
    map.groups = [...map.groups, group];
    map.layers.find((l) => l.id === layerId)!.group = group.id;
  });
}

// The layers stay where they are.
export function ungroup(groupId: string): Command {
  return restack((map) => {
    for (const layer of map.layers) if (layer.group === groupId) layer.group = null;
  });
}

// Takes its layers with it.
export function removeGroup(groupId: string): Command {
  return restack((map) => {
    map.layers = map.layers.filter((l) => l.group !== groupId);
  });
}

// Moves the layer just above or below another, into the group given or out of any. Beside itself, it stays put and
// only changes group.
export function placeLayer(layerId: string, besideId: string, above: boolean, group: string | null): Command {
  return restack((map) => {
    const layer = map.layers.find((l) => l.id === layerId)!;
    if (besideId !== layerId) {
      map.layers = map.layers.filter((l) => l !== layer);
      insertBy(map, [layer], besideId, above);
    }
    layer.group = group;
  });
}

// Moves the group's layers together, in their order, just above or below a layer outside it.
export function placeGroup(groupId: string, besideId: string, above: boolean): Command {
  return restack((map) => {
    const members = map.layers.filter((l) => l.group === groupId);
    map.layers = map.layers.filter((l) => l.group !== groupId);
    insertBy(map, members, besideId, above);
  });
}

export function updateGroup(groupId: string, changes: Partial<GroupProps>): Command {
  let previous: Partial<GroupProps>;
  const find = (map: MapDocument) => map.groups.find((g) => g.id === groupId)!;
  return {
    apply: (map) => {
      const group = find(map);
      previous = Object.fromEntries(Object.keys(changes).map((key) => [key, group[key as keyof GroupProps]]));
      Object.assign(group, changes);
    },
    revert: (map) => Object.assign(find(map), previous),
  };
}
