import type { EditableLayer } from "$lib/edit/editable";
import { offsetBy, pointMap, sizeFactor } from "$lib/edit/transform";
import { setPaintMarks } from "$lib/map/commands";
import { newId, paintLayer, type PaintMark } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { shapeCenter, shapeContains, shapeRings, transformShape } from "$lib/shapes/shapes";

const centerOf = (marks: PaintMark[]) => shapeCenter(marks.flatMap((m) => m.shape));

// Each stroke or fill is an item, erasers included, so clicking the gap an eraser left picks it up to move it.
export function paintEditable(editor: Editor, layerId: string): EditableLayer {
  const marks = () => paintLayer(editor.map, layerId).marks;
  const picked = (ids: string[]) => marks().filter((m) => ids.includes(m.id));

  return {
    kind: "paint",
    ids: () => marks().map((m) => m.id),
    itemAt: (point) => marks().findLast((m) => shapeContains(m.shape, point))?.id ?? null,
    outline: (id) => shapeRings(marks().find((m) => m.id === id)!.shape),
    grab(ids) {
      const before = marks();
      const middle = centerOf(picked(ids)).x;
      return (change) => {
        const reshape = pointMap(change, middle);
        const grow = sizeFactor(change);
        const changed = before.map((m) =>
          ids.includes(m.id) ? { ...m, shape: transformShape(m.shape, reshape), softness: m.softness * grow } : m,
        );
        return { command: setPaintMarks(layerId, changed), ids };
      };
    },
    remove: (ids) => setPaintMarks(layerId, marks().filter((m) => !ids.includes(m.id))),
    copy(ids) {
      const items = picked(ids);
      return { kind: "paint", items, center: centerOf(items) };
    },
    paste(copied, offset) {
      const shift = offsetBy(offset);
      const pasted = (copied.items as PaintMark[]).map((m) => ({ ...m, id: newId(), shape: transformShape(m.shape, shift) }));
      return { command: setPaintMarks(layerId, [...marks(), ...pasted]), ids: pasted.map((m) => m.id) };
    },
  };
}
