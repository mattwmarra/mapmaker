import type { Point } from "$lib/canvas/viewport";
import type { Size } from "$lib/grid/snap";
import { newId, type Label } from "$lib/map/document";

// How far along its width a label's point sits.
export const alignAnchor: Record<Label["align"], number> = { left: 0, center: 0.5, right: 1 };

// A new label takes the look of the last one on its layer, so a run of room numbers comes out matching. The first is
// light text outlined in dark, which reads over anything.
export function newLabel(at: Point, cellSize: number, last: Label | undefined): Label {
  const look: Pick<Label, "size" | "font" | "color" | "outline" | "align"> = last ?? {
    size: cellSize / 2,
    font: "serif",
    color: "#f4ecd8",
    outline: { color: "#1b1d22", width: cellSize / 32 },
    align: "center",
  };
  const { size, font, color, outline, align } = look;
  return { id: newId(), text: "", x: at.x, y: at.y, size, rotation: 0, font, color, outline: { ...outline }, align };
}

// The point as seen from the label: across its text and down it, from its own point.
function toLabel(label: Label, point: Point): Point {
  const dx = point.x - label.x;
  const dy = point.y - label.y;
  const cos = Math.cos(label.rotation);
  const sin = Math.sin(label.rotation);
  return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
}

// The corners of the box its text fills, turned with it. Size is the text's, as drawn.
export function labelCorners(label: Label, size: Size): Point[] {
  const left = -alignAnchor[label.align] * size.width;
  const top = -size.height / 2;
  const cos = Math.cos(label.rotation);
  const sin = Math.sin(label.rotation);
  return [
    { x: left, y: top },
    { x: left + size.width, y: top },
    { x: left + size.width, y: top + size.height },
    { x: left, y: top + size.height },
  ].map((p) => ({ x: label.x + p.x * cos - p.y * sin, y: label.y + p.x * sin + p.y * cos }));
}

// Searches from the top of the stack, so the label you can see is the one you get. A label not drawn yet has no size.
export function labelAt(labels: Label[], point: Point, sizeOf: (label: Label) => Size | null) {
  return labels.findLast((label) => {
    const size = sizeOf(label);
    if (!size) return false;
    const local = toLabel(label, point);
    const left = -alignAnchor[label.align] * size.width;
    return local.x >= left && local.x <= left + size.width && Math.abs(local.y) <= size.height / 2;
  });
}
