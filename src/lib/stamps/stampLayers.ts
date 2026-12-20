import type { Command } from "$lib/map/commands";
import { layerLocked, layerShown, type MapDocument } from "$lib/map/document";

// A stamp selection can reach past its layer, such as every barrel on the map, so its edits run on each stamp layer.
// The stamp commands pass over ids a layer does not hold.
export function onStampLayers(command: (layerId: string) => Command): Command {
  let applied: Command[] = [];
  return {
    apply(map) {
      applied = map.layers.filter((l) => l.kind === "stamps").map((l) => command(l.id));
      for (const c of applied) c.apply(map);
    },
    revert(map) {
      for (const c of applied.toReversed()) c.revert(map);
    },
  };
}

// Layers the builder hid or locked are left out, as tools leave them alone.
export function usableStampLayers(map: MapDocument) {
  return map.layers.flatMap((l) => (l.kind === "stamps" && layerShown(map, l) && !layerLocked(map, l) ? [l] : []));
}
