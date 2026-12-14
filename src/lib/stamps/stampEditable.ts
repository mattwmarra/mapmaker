import type { EditableLayer } from "$lib/edit/editable";
import { selectedStamps } from "$lib/edit/selection";
import { duplicated, mirrored, moved, rotated, scaled, type Change, type StampChanges } from "$lib/edit/transform";
import { addStamps, removeStamps, restackStamps, updateStamps } from "$lib/map/commands";
import { stampLayer, type Stamp } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";

function stampChanges(stamps: Stamp[], change: Change): StampChanges {
  switch (change.kind) {
    case "move":
      return moved(stamps, change.offset);
    case "scale":
      return scaled(stamps, change.center, change.factor);
    case "rotate":
      return rotated(stamps, change.center, change.angle);
    case "flip":
      return mirrored(stamps);
    // Stamps offer no stretch handles, but would keep their places within the selection if they did.
    case "stretch":
      return new Map(stamps.map((s) => [s.id, change.reshape(s)]));
  }
}

export function stampEditable(editor: Editor, layerId: string): EditableLayer {
  const layer = () => stampLayer(editor.map, layerId);
  const stamps = (ids: string[]) => selectedStamps(editor.map, layerId, new Set(ids));

  return {
    kind: "stamps",
    ids: () => layer().stamps.map((s) => s.id),
    itemAt: (point, canvas) => canvas.scene.stampAt(layer(), point),
    outline(id, canvas) {
      const corners = canvas.scene.stampCorners(id);
      return corners ? [corners] : [];
    },
    grab(ids) {
      // Copies, because previews change the live stamps.
      const originals = stamps(ids).map((s) => ({ ...s }));
      return (change) => ({ command: updateStamps(layerId, stampChanges(originals, change)), ids });
    },
    remove: (ids) => removeStamps(layerId, ids),
    // Centered on the stamps' positions rather than their images, so a paste lands where the stamps would snap.
    copy(ids) {
      const items = stamps(ids).map((s) => ({ ...s }));
      const xs = items.map((s) => s.x);
      const ys = items.map((s) => s.y);
      const center = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
      return { kind: "stamps", items, center };
    },
    paste(copied, offset) {
      const pasted = duplicated(copied.items as Stamp[], offset);
      return { command: addStamps(layerId, pasted), ids: pasted.map((s) => s.id) };
    },
    menu(ids) {
      const blocking = stamps(ids).every((s) => s.blocksLight);
      const toggleBlocking = () =>
        editor.run(updateStamps(layerId, new Map(ids.map((id) => [id, { blocksLight: !blocking }]))));
      return [
        { label: "Bring to Front", action: () => editor.run(restackStamps(layerId, ids, true)) },
        { label: "Send to Back", action: () => editor.run(restackStamps(layerId, ids, false)) },
        { label: "Blocks Light", checked: blocking, action: toggleBlocking },
      ];
    },
  };
}
