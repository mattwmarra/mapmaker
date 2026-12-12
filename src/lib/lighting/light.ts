import type { Point } from "$lib/canvas/viewport";
import type { Rect } from "$lib/edit/box";
import { newId, type Light } from "$lib/map/document";

// What the next light gets; the two points come from the drag that draws it.
export type LightSettings = Omit<Light, "id" | "x1" | "y1" | "x2" | "y2">;

const LIGHT_COLOR = "#ffd9a0";
const SHADOW_COLOR = "#000000";

export function defaultLightSettings(): LightSettings {
  return { shape: "circle", shadow: false, color: LIGHT_COLOR, intensity: 1, softness: 0.6, width: 512, spread: 45 };
}

// Swaps an untouched default color along with the switch, since a warm shadow barely darkens anything.
export function shadowChange(current: LightSettings, shadow: boolean): Partial<LightSettings> {
  const untouched = current.color === (current.shadow ? SHADOW_COLOR : LIGHT_COLOR);
  return untouched ? { shadow, color: shadow ? SHADOW_COLOR : LIGHT_COLOR } : { shadow };
}

export function createLight(settings: LightSettings, from: Point, to: Point): Light {
  return { id: newId(), ...settings, x1: from.x, y1: from.y, x2: to.x, y2: to.y };
}

export const lightStart = (light: Light): Point => ({ x: light.x1, y: light.y1 });
export const lightEnd = (light: Light): Point => ({ x: light.x2, y: light.y2 });
export const lightReach = (light: Light) => Math.hypot(light.x2 - light.x1, light.y2 - light.y1);

export function distanceToSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

// A gradient lights everything before its start too, so it covers the light map's whole area.
export function lightBounds(light: Light, area: Rect): Rect {
  if (light.shape === "gradient") return area;
  if (light.shape === "line") {
    const x = Math.min(light.x1, light.x2) - light.width;
    const y = Math.min(light.y1, light.y2) - light.width;
    return { x, y, width: Math.abs(light.x2 - light.x1) + light.width * 2, height: Math.abs(light.y2 - light.y1) + light.width * 2 };
  }
  const reach = lightReach(light);
  return { x: light.x1 - reach, y: light.y1 - reach, width: reach * 2, height: reach * 2 };
}

// Whether a click lands on the lit area. Gradients cover the whole map, so they are picked by their handles only.
export function lightContains(light: Light, point: Point) {
  const start = lightStart(light);
  const distance = Math.hypot(point.x - start.x, point.y - start.y);
  switch (light.shape) {
    case "circle":
      return distance <= lightReach(light);
    case "line":
      return distanceToSegment(point, start, lightEnd(light)) <= light.width;
    case "cone": {
      if (distance > lightReach(light)) return false;
      const pointing = Math.atan2(light.y2 - light.y1, light.x2 - light.x1);
      const turn = Math.atan2(point.y - start.y, point.x - start.x) - pointing;
      const off = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
      return off <= (light.spread * Math.PI) / 360;
    }
    case "gradient":
      return false;
  }
}
