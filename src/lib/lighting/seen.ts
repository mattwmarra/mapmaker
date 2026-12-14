import type { Point } from "$lib/canvas/viewport";
import type { Layer, MapDocument, Shape, Stamp } from "$lib/map/document";
import { shapeBounds, shapeContains } from "$lib/shapes/shapes";

// The same bar a pixel clears to count as solid in an image's outline.
const SEEN = 0.5;
// Points just inside the outline, so a cover cut exactly to the stamp's edge still counts as over it.
const INSET = 0.9;

const bounds = new WeakMap<Shape, ReturnType<typeof shapeBounds>>();

function within(shape: Shape, point: Point) {
  let box = bounds.get(shape);
  if (!box) {
    box = shapeBounds(shape);
    bounds.set(shape, box);
  }
  if (point.x < box.minX || point.x > box.maxX || point.y < box.minY || point.y > box.maxY) return false;
  return shapeContains(shape, point);
}

// How much of what lies under the point a layer hides. Only plainly blended paint, floors and room floors hide what is
// under them; stamps over stamps are left out, since an image's outline is its hull and would hide too much.
function cover(layer: Layer, point: Point) {
  if (!layer.visible || layer.blendMode !== "normal") return 0;
  switch (layer.kind) {
    case "paint": {
      const hidden = layer.marks.reduce((hidden, mark) => {
        if (!within(mark.shape, point)) return hidden;
        return mark.pattern ? hidden + (1 - hidden) * mark.opacity : hidden * (1 - mark.opacity);
      }, 0);
      return hidden * layer.opacity;
    }
    case "floor":
      return layer.areas.some((area) => within(area.shape, point)) ? layer.opacity : 0;
    case "structure":
      return layer.structures.some((s) => s.rooms.some((room) => room.floor && within(room.shape, point))) ? layer.opacity : 0;
    default:
      return 0;
  }
}

// Whether the builder can see enough of a stamp for it to cast a shadow: some part of it shows at least half through its
// own opacity and whatever is drawn over it. A stamp buried under a floor, or faded almost away, blocks no light.
export function isSeen(map: MapDocument, stamp: Stamp, outline: Point[]) {
  const index = map.layers.findIndex((l) => l.kind === "stamps" && l.stamps.includes(stamp));
  const layer = map.layers[index];
  const above = map.layers.slice(index + 1);
  const center = {
    x: outline.reduce((sum, p) => sum + p.x, 0) / outline.length,
    y: outline.reduce((sum, p) => sum + p.y, 0) / outline.length,
  };
  const inset = (p: Point) => ({ x: center.x + (p.x - center.x) * INSET, y: center.y + (p.y - center.y) * INSET });
  const samples = [
    center,
    ...outline.flatMap((p, i) => {
      const q = outline[(i + 1) % outline.length];
      return [inset(p), inset({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })];
    }),
  ];
  return samples.some(
    (point) => above.reduce((shows, l) => shows * (1 - cover(l, point)), stamp.opacity * layer.opacity) >= SEEN,
  );
}
