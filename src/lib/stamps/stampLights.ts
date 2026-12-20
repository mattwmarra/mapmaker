import type { Point } from "$lib/canvas/viewport";
import type { Copied } from "$lib/edit/editable";
import type { StampChanges } from "$lib/edit/transform";
import { createLight, lightReach } from "$lib/lighting/light";
import {
  addLights,
  addStamps,
  removeLights,
  together,
  updateLights,
  type Command,
  type LightProps,
} from "$lib/map/commands";
import { newId, type Light, type MapDocument, type Stamp } from "$lib/map/document";
import { traitsOf, type AssetTraits, type StampLight } from "$lib/traits/traits";
import { addLayerOf, topmostLayer } from "$lib/ui/modeLayers";

// A light a stamp carries, such as a torch's flame, and the lighting layer it is on.
export interface CarriedLight {
  layerId: string;
  light: Light;
}

// Copied stamps bring their lights along, so a cut torch pastes back lit.
export interface CopiedStamps extends Copied {
  lights: CarriedLight[];
}

// Copies, because previews change the live lights.
export function carriedLights(map: MapDocument, stampIds: Set<string>): CarriedLight[] {
  return map.layers.flatMap((layer) => {
    if (layer.kind !== "lighting") return [];
    const carried = layer.lights.filter((l) => l.stamp !== null && stampIds.has(l.stamp));
    return carried.map((l) => ({ layerId: layer.id, light: { ...l } }));
  });
}

function byLayer<T>(carried: CarriedLight[], entry: (light: Light) => T) {
  const layers = new Map<string, T[]>();
  for (const { layerId, light } of carried) layers.set(layerId, [...(layers.get(layerId) ?? []), entry(light)]);
  return [...layers];
}

// Where Light mode would put a light: the topmost lighting layer, or a new one when the map has none to use.
function lightingFor(map: MapDocument): { id: string; commands: Command[] } {
  const layer = topmostLayer(map, ["lighting"]);
  if (layer) return { id: layer.id, commands: [] };
  const made = addLayerOf(map, "lighting");
  return { id: made.id, commands: [made.command] };
}

// Back on the layer each light came from while the map still has it.
function addCarried(map: MapDocument, carried: CarriedLight[]): Command[] {
  const commands: Command[] = [];
  let lighting: string | undefined;
  const placed = carried.map((c) => {
    if (map.layers.some((l) => l.id === c.layerId)) return c;
    if (!lighting) {
      const found = lightingFor(map);
      lighting = found.id;
      commands.push(...found.commands);
    }
    return { ...c, layerId: lighting };
  });
  return [...commands, ...byLayer(placed, (l) => l).map(([id, lights]) => addLights(id, lights))];
}

function carriedLight(map: MapDocument, stamp: Stamp, { reach, ...settings }: StampLight): Light {
  const edge = { x: stamp.x + reach * map.cellSize, y: stamp.y };
  return { ...createLight(settings, stamp, edge), stamp: stamp.id };
}

// The light the stamp's asset gives off, if any, centered on it.
function lightOf(map: MapDocument, stamp: Stamp): Light | null {
  const { light } = traitsOf(map, stamp.asset);
  return light && carriedLight(map, stamp, light);
}

// Reach is in squares and stretches each light along its own heading, so a cone turned in Light mode keeps facing its
// way.
function changeCarried(carried: CarriedLight[], cellSize: number, change: Partial<StampLight>): Command[] {
  const { reach, ...settings } = change;
  return byLayer(carried, (light): [string, Partial<LightProps>] => {
    if (reach === undefined) return [light.id, settings];
    const stretch = (reach * cellSize) / lightReach(light);
    const x2 = light.x1 + (light.x2 - light.x1) * stretch;
    const y2 = light.y1 + (light.y2 - light.y1) * stretch;
    return [light.id, { ...settings, x2, y2 }];
  }).map(([id, changed]) => updateLights(id, new Map(changed)));
}

// An image's light trait reaches every stamp of it on the map. Turning it on lights the stamps not lit yet, turning it
// off puts their lights out, and changing a setting changes only that one, so a light tuned in Light mode keeps the
// rest.
export function traitLights(map: MapDocument, assets: string[], change: Partial<AssetTraits>): Command[] {
  const after = change.light;
  if (after === undefined) return [];
  const commands: Command[] = [];
  const lights: Light[] = [];
  for (const asset of assets) {
    const stamps = map.layers.flatMap((l) => (l.kind === "stamps" ? l.stamps.filter((s) => s.asset === asset) : []));
    const carried = carriedLights(map, new Set(stamps.map((s) => s.id)));
    const before = traitsOf(map, asset).light;
    if (!after) {
      commands.push(...removeCarried(carried));
    } else if (before) {
      const changed = Object.entries(after).filter(([key, value]) => before[key as keyof StampLight] !== value);
      commands.push(...changeCarried(carried, map.cellSize, Object.fromEntries(changed)));
    } else {
      const lit = new Set(carried.map((c) => c.light.stamp));
      lights.push(...stamps.filter((s) => !lit.has(s.id)).map((s) => carriedLight(map, s, after)));
    }
  }
  if (lights.length === 0) return commands;
  const lighting = lightingFor(map);
  return [...commands, ...lighting.commands, addLights(lighting.id, lights)];
}

// Places the stamps lit, in one undo step with their lights and any lighting layer made for them.
export function placeStamps(map: MapDocument, layerId: string, stamps: Stamp[]): Command {
  const lights = stamps.flatMap((s) => lightOf(map, s) ?? []);
  if (lights.length === 0) return addStamps(layerId, stamps);
  const lighting = lightingFor(map);
  return together([addStamps(layerId, stamps), ...lighting.commands, addLights(lighting.id, lights)]);
}

// Each light moves as far as its stamp, so one nudged off center in Light mode keeps its place on the stamp. A turned or
// scaled stamp keeps its light's reach, since a bigger torch burns no brighter.
export function followStamps(carried: CarriedLight[], originals: Stamp[], changes: StampChanges): Command[] {
  const stamps = new Map(originals.map((s) => [s.id, s]));
  return byLayer(carried, (light): [string, Partial<LightProps>] => {
    const stamp = stamps.get(light.stamp!)!;
    const change = changes.get(stamp.id);
    const dx = (change?.x ?? stamp.x) - stamp.x;
    const dy = (change?.y ?? stamp.y) - stamp.y;
    return [light.id, { x1: light.x1 + dx, y1: light.y1 + dy, x2: light.x2 + dx, y2: light.y2 + dy }];
  }).map(([id, changed]) => updateLights(id, new Map(changed)));
}

export function removeCarried(carried: CarriedLight[]): Command[] {
  return byLayer(carried, (light) => light.id).map(([id, ids]) => removeLights(id, ids));
}

// New lights for the stamps' copies, moved along with them.
export function pasteCarried(map: MapDocument, copied: CopiedStamps, pasted: Stamp[], offset: Point): Command[] {
  const copies = new Map((copied.items as Stamp[]).map((s, i) => [s.id, pasted[i].id]));
  const lights = copied.lights.map(({ layerId, light }) => ({
    layerId,
    light: {
      ...light,
      id: newId(),
      stamp: copies.get(light.stamp!)!,
      x1: light.x1 + offset.x,
      y1: light.y1 + offset.y,
      x2: light.x2 + offset.x,
      y2: light.y2 + offset.y,
    },
  }));
  return addCarried(map, lights);
}
