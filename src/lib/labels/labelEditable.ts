import type { Point } from "$lib/canvas/viewport";
import type { EditableLayer } from "$lib/edit/editable";
import { offsetBy, pointMap, sizeFactor } from "$lib/edit/transform";
import { labelLayer, newId, type Label } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { addLabels, removeLabels, updateLabels, type LabelProps } from "./commands";
import { labelAt, labelCorners } from "./label";

function centerOf(labels: Label[]): Point {
  const xs = labels.map((l) => l.x);
  const ys = labels.map((l) => l.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

// A label scales by its font size and outline, and turns with its rotation. A flip mirrors where labels sit and how they
// lean, but never the text itself, which would read backwards.
export function labelEditable(editor: Editor, layerId: string): EditableLayer {
  const labels = () => labelLayer(editor.map, layerId).labels;
  const picked = (ids: string[]) => labels().filter((l) => ids.includes(l.id));

  return {
    kind: "labels",
    ids: () => labels().map((l) => l.id),
    itemAt: (point, canvas) => labelAt(labels(), point, (l) => canvas.scene.labelSize(l.id))?.id ?? null,
    outline(id, canvas) {
      const size = canvas.scene.labelSize(id);
      return size ? [labelCorners(labels().find((l) => l.id === id)!, size)] : [];
    },
    grab(ids) {
      // Copies, because previews change the live labels.
      const originals = picked(ids).map((l) => ({ ...l }));
      const middle = centerOf(originals).x;
      return (change) => {
        const place = pointMap(change, middle);
        const grow = sizeFactor(change);
        const turn = change.kind === "rotate" ? change.angle : 0;
        const changes = new Map<string, Partial<LabelProps>>(
          originals.map((l) => {
            const at = place(l);
            const rotation = change.kind === "flip" ? -l.rotation : l.rotation + turn;
            const outline = { ...l.outline, width: l.outline.width * grow };
            return [l.id, { x: at.x, y: at.y, size: l.size * grow, outline, rotation }];
          }),
        );
        return { command: updateLabels(layerId, changes), ids };
      };
    },
    remove: (ids) => removeLabels(layerId, ids),
    copy(ids) {
      const items = picked(ids).map((l) => ({ ...l }));
      return { kind: "labels", items, center: centerOf(items) };
    },
    paste(copied, offset) {
      const shift = offsetBy(offset);
      const pasted = (copied.items as Label[]).map((l) => ({ ...l, ...shift(l), id: newId() }));
      return { command: addLabels(layerId, pasted), ids: pasted.map((l) => l.id) };
    },
  };
}
