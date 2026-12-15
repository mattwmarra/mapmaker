import { distanceToSegment } from "$lib/canvas/geometry";
import type { Point } from "$lib/canvas/viewport";
import type { Rect } from "$lib/edit/box";
import { newId, type Light } from "$lib/map/document";
import { edgeBounds, edgeDistance, sweptShare } from "./edge";

// What the next light gets; its points come from the drag that draws it.
export type LightSettings = Omit<Light, "id" | "x1" | "y1" | "x2" | "y2" | "points" | "stamp">;

const LIGHT_COLOR = "#ffd9a0";
const SHADOW_COLOR = "#000000";

export function defaultLightSettings(): LightSettings {
  return { shape: "circle", shadow: false, color: LIGHT_COLOR, intensity: 1, softness: 0.6, width: 512, spread: 45, global: false, flicker: 0, pulse: 0, on: true };
}

// Swaps an untouched default color along with the switch, since a warm shadow barely darkens anything.
export function shadowChange(current: LightSettings, shadow: boolean): Partial<LightSettings> {
  const untouched = current.color === (current.shadow ? SHADOW_COLOR : LIGHT_COLOR);
  return untouched ? { shadow, color: shadow ? SHADOW_COLOR : LIGHT_COLOR } : { shadow };
}

export function createLight(settings: LightSettings, from: Point, to: Point): Light {
  return { id: newId(), ...settings, x1: from.x, y1: from.y, x2: to.x, y2: to.y, points: [], stamp: null };
}

export const lightStart = (light: Light): Point => ({ x: light.x1, y: light.y1 });
export const lightEnd = (light: Light): Point => ({ x: light.x2, y: light.y2 });
export const lightReach = (light: Light) => Math.hypot(light.x2 - light.x1, light.y2 - light.y1);

// A gradient lights everything before its start too, so it covers the light map's whole area.
export function lightBounds(light: Light, area: Rect): Rect {
  if (light.shape === "gradient") return area;
  if (light.shape === "edge") return edgeBounds(light);
  if (light.shape === "line") {
    const x = Math.min(light.x1, light.x2) - light.width;
    const y = Math.min(light.y1, light.y2) - light.width;
    return { x, y, width: Math.abs(light.x2 - light.x1) + light.width * 2, height: Math.abs(light.y2 - light.y1) + light.width * 2 };
  }
  const reach = lightReach(light);
  return { x: light.x1 - reach, y: light.y1 - reach, width: reach * 2, height: reach * 2 };
}

// How far a point is from where a light shines from: its source, or the nearest point along a line, gradient or edge.
export function distanceFromSource(light: Light, point: Point) {
  if (light.shape === "edge") return edgeDistance(light, point);
  const start = lightStart(light);
  if (light.shape === "line" || light.shape === "gradient") return distanceToSegment(point, start, lightEnd(light));
  return Math.hypot(point.x - start.x, point.y - start.y);
}

// Where lights overlap, a click goes to the one shining from nearest it, so each torch in a row can still be picked.
export function lightAt(lights: Light[], point: Point, reach: number) {
  return lights
    .filter((l) => lightCovers(l, point, reach))
    .reduce<Light | null>(
      (nearest, l) => (!nearest || distanceFromSource(l, point) <= distanceFromSource(nearest, point) ? l : nearest),
      null,
    );
}

// Whether a click lands in a light: anywhere it shines, or within reach of its source, so a light too small to hit stays
// clickable. A gradient lights the whole map, so only its line counts. Reach is in map pixels.
export function lightCovers(light: Light, point: Point, reach: number) {
  const distance = distanceFromSource(light, point);
  if (distance <= reach) return true;
  switch (light.shape) {
    case "gradient":
      return false;
    case "edge":
      return sweptShare(light, point) !== null;
    case "line":
      return distance <= light.width;
    case "circle":
      return distance <= lightReach(light);
    case "cone": {
      if (distance > lightReach(light)) return false;
      const facing = Math.atan2(light.y2 - light.y1, light.x2 - light.x1);
      const turn = Math.atan2(point.y - light.y1, point.x - light.x1) - facing;
      return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) <= ((light.spread / 2) * Math.PI) / 180;
    }
  }
}
