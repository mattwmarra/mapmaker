import type { Point } from "$lib/canvas/viewport";
import type { MapDocument, StampLayer } from "$lib/map/document";
import { shapeContains } from "$lib/shapes/shapes";
import { usableStampLayers } from "$lib/stamps/stampLayers";
import { roomAt } from "$lib/structures/structures";

export type MatchScope = "room" | "layer" | "map";

// Stamps of the same art as the selected ones, so a whole map can be restyled from one right-click. Each scope keeps
// to the rooms or layers the selected stamps are in, or reaches every stamp layer that is not hidden or locked.
export function matchingStamps(map: MapDocument, ids: ReadonlySet<string>, scope: MatchScope): string[] {
  const usable = usableStampLayers(map);
  const selected = usable.flatMap((l) => l.stamps.filter((s) => ids.has(s.id)));
  const assets = new Set(selected.map((s) => s.asset));
  const layers = scope === "map" ? usable : usable.filter((l) => l.stamps.some((s) => ids.has(s.id)));
  const matches = (layer: StampLayer) => layer.stamps.filter((s) => assets.has(s.asset));
  if (scope !== "room") return layers.flatMap(matches).map((s) => s.id);

  const structures = map.layers.flatMap((l) => (l.kind === "structure" ? l.structures : []));
  const rooms = selected.flatMap((s) => roomAt(structures, s)?.room ?? []);
  const inRooms = (point: Point) => rooms.some((r) => shapeContains(r.shape, point));
  return layers.flatMap((l) => matches(l).filter(inRooms)).map((s) => s.id);
}
