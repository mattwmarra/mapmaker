import type { EditableLayer } from "$lib/edit/editable";
import { offsetBy, pointMap, sizeFactor } from "$lib/edit/transform";
import { setWaterBodies } from "$lib/map/commands";
import { newId, waterLayer, type WaterBody } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import type { MenuEntry } from "$lib/ui/menu";
import { shapeCenter, shapeContains, shapeRings, transformShape } from "$lib/shapes/shapes";

const centerOf = (bodies: WaterBody[]) => shapeCenter(bodies.flatMap((b) => b.shape));

// Each body is an item, and its shore scales along with it. A body moved onto another overlaps it rather than joining
// it, the way paint marks do, so a drag can always be taken back to where it started.
export function waterEditable(editor: Editor, layerId: string): EditableLayer {
  const bodies = () => waterLayer(editor.map, layerId).bodies;
  const picked = (ids: string[]) => bodies().filter((b) => ids.includes(b.id));

  function toggle(ids: string[], label: string, key: "foam" | "ripples"): MenuEntry {
    const on = picked(ids).every((b) => b[key]);
    const changed = bodies().map((b) => (ids.includes(b.id) ? { ...b, [key]: !on } : b));
    return { label, checked: on, action: () => editor.run(setWaterBodies(layerId, changed)) };
  }

  return {
    kind: "water",
    ids: () => bodies().map((b) => b.id),
    itemAt: (point) => bodies().findLast((b) => shapeContains(b.shape, point))?.id ?? null,
    outline: (id) => shapeRings(bodies().find((b) => b.id === id)!.shape),
    grab(ids) {
      const before = bodies();
      const middle = centerOf(picked(ids)).x;
      return (change) => {
        const reshape = pointMap(change, middle);
        const grow = sizeFactor(change);
        const changed = before.map((b) =>
          ids.includes(b.id) ? { ...b, shape: transformShape(b.shape, reshape), shore: b.shore * grow } : b,
        );
        return { command: setWaterBodies(layerId, changed), ids };
      };
    },
    remove: (ids) => setWaterBodies(layerId, bodies().filter((b) => !ids.includes(b.id))),
    copy(ids) {
      const items = picked(ids);
      return { kind: "water", items, center: centerOf(items) };
    },
    paste(copied, offset) {
      const shift = offsetBy(offset);
      const pasted = (copied.items as WaterBody[]).map((b) => ({ ...b, id: newId(), shape: transformShape(b.shape, shift) }));
      return { command: setWaterBodies(layerId, [...bodies(), ...pasted]), ids: pasted.map((b) => b.id) };
    },
    menu: (ids) => [toggle(ids, "Foam", "foam"), toggle(ids, "Ripples", "ripples")],
  };
}
