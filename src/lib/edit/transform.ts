import type { Point } from "$lib/canvas/viewport";
import type { StampProps } from "$lib/map/commands";
import { newId, type Stamp } from "$lib/map/document";

export type StampChanges = Map<string, Partial<StampProps>>;

// What a drag on the selection, or a key, does to it. A flip mirrors the selection across its own middle, and a stretch
// moves every point the way dragging a room's handle does.
export type Change =
  | { kind: "move"; offset: Point }
  | { kind: "scale"; center: Point; factor: number }
  | { kind: "rotate"; center: Point; angle: number }
  | { kind: "flip" }
  | { kind: "stretch"; reshape: (p: Point) => Point };

export const ROTATION_SNAP = Math.PI / 12;
export const QUARTER_TURN = Math.PI / 2;
const MIN_SCALE_FACTOR = 0.01;

export function moved(stamps: Stamp[], offset: Point): StampChanges {
  return new Map(stamps.map((s) => [s.id, { x: s.x + offset.x, y: s.y + offset.y }]));
}

// Positions scale away from the center too, so a group grows as one piece instead of each stamp in place.
export function scaled(stamps: Stamp[], center: Point, factor: number): StampChanges {
  const f = Math.max(MIN_SCALE_FACTOR, factor);
  return new Map(
    stamps.map((s) => [
      s.id,
      { x: center.x + (s.x - center.x) * f, y: center.y + (s.y - center.y) * f, scale: s.scale * f },
    ]),
  );
}

export function rotated(stamps: Stamp[], center: Point, angle: number): StampChanges {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return new Map(
    stamps.map((s) => {
      const dx = s.x - center.x;
      const dy = s.y - center.y;
      return [s.id, { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos, rotation: s.rotation + angle }];
    }),
  );
}

// Mirroring a rotated shape reverses its rotation as well as flipping it.
export function mirrored(stamps: Stamp[]): StampChanges {
  const xs = stamps.map((s) => s.x);
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
  return new Map(stamps.map((s) => [s.id, { x: 2 * centerX - s.x, rotation: -s.rotation, flipX: !s.flipX }]));
}

export function duplicated(stamps: Stamp[], offset: Point): Stamp[] {
  return stamps.map((s) => ({ ...s, id: newId(), x: s.x + offset.x, y: s.y + offset.y }));
}

export const offsetBy = (offset: Point) => (p: Point) => ({ x: p.x + offset.x, y: p.y + offset.y });

// The change as a mapping of points, for items made of shapes and lines rather than stamps. A flip mirrors across the
// middle given, since it depends on how far the items reach.
export function pointMap(change: Change, middleX: number): (p: Point) => Point {
  switch (change.kind) {
    case "move":
      return offsetBy(change.offset);
    case "scale": {
      const { center } = change;
      const f = sizeFactor(change);
      return (p) => ({ x: center.x + (p.x - center.x) * f, y: center.y + (p.y - center.y) * f });
    }
    case "rotate": {
      const { center } = change;
      const cos = Math.cos(change.angle);
      const sin = Math.sin(change.angle);
      return (p) => {
        const dx = p.x - center.x;
        const dy = p.y - center.y;
        return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
      };
    }
    case "flip":
      return (p) => ({ x: 2 * middleX - p.x, y: p.y });
    case "stretch":
      return change.reshape;
  }
}

// How much the change grows sizes that go with an item, such as the soft edge of a paint stroke.
export function sizeFactor(change: Change) {
  return change.kind === "scale" ? Math.max(MIN_SCALE_FACTOR, change.factor) : 1;
}

export function snapAngle(angle: number, step = ROTATION_SNAP) {
  return Math.round(angle / step) * step;
}
