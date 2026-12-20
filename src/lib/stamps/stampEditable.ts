import { menuItem } from "$lib/actions/action";
import { actions } from "$lib/actions/actions.svelte";
import type { EditableLayer } from "$lib/edit/editable";
import { selectedStamps } from "$lib/edit/selection";
import { duplicated, mirrored, moved, rotated, scaled, type Change, type StampChanges } from "$lib/edit/transform";
import { addStamps, removeStamps, restackStamps, together, updateStamps } from "$lib/map/commands";
import { stampLayer, type Stamp } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { carriedLights, followStamps, pasteCarried, removeCarried, type CopiedStamps } from "./stampLights";
import { onStampLayers, usableStampLayers } from "./stampLayers";
import { hangMoved, loadedTexture, mountingWalls } from "./wallMount";

// Registered by the page, which holds the stamp selection and the asset browser's pick.
const swapActionIds = [
  "selection.selectAssetInRoom",
  "selection.selectAssetOnLayer",
  "selection.selectAssetEverywhere",
  "selection.swapArt",
];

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

function loadedSize(stamp: Stamp) {
  const art = loadedTexture(stamp.asset);
  return art && { width: art.width * stamp.scale, height: art.height * stamp.scale };
}

// The selection may hold stamps from other stamp layers, so changes to it reach every stamp layer, while what is added
// lands on this one.
export function stampEditable(editor: Editor, layerId: string): EditableLayer {
  const layer = () => stampLayer(editor.map, layerId);
  const stamps = (ids: string[]) => selectedStamps(editor.map, new Set(ids));
  const update = (changes: StampChanges) => onStampLayers((id) => updateStamps(id, changes));

  return {
    kind: "stamps",
    ids: () => layer().stamps.map((s) => s.id),
    selectableIds: () => usableStampLayers(editor.map).flatMap((l) => l.stamps.map((s) => s.id)),
    itemAt: (point, canvas) => canvas.scene.stampAt(layer(), point),
    outline(id, canvas) {
      const corners = canvas.scene.stampCorners(id);
      return corners ? [corners] : [];
    },
    grab(ids) {
      // Copies, because previews change the live stamps.
      const originals = stamps(ids).map((s) => ({ ...s }));
      const lights = carriedLights(editor.map, new Set(ids));
      const walls = mountingWalls(editor.map);
      return (change) => {
        let changes = stampChanges(originals, change);
        if (change.kind === "move") changes = hangMoved(editor.map, walls, originals, changes, loadedSize);
        return { command: together([update(changes), ...followStamps(lights, originals, changes)]), ids };
      };
    },
    remove: (ids) =>
      together([onStampLayers((id) => removeStamps(id, ids)), ...removeCarried(carriedLights(editor.map, new Set(ids)))]),
    // Centered on the stamps' positions rather than their images, so a paste lands where the stamps would snap.
    copy(ids): CopiedStamps {
      const items = stamps(ids).map((s) => ({ ...s }));
      const xs = items.map((s) => s.x);
      const ys = items.map((s) => s.y);
      const center = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
      return { kind: "stamps", items, center, lights: carriedLights(editor.map, new Set(ids)) };
    },
    paste(copied, offset) {
      const pasted = duplicated(copied.items as Stamp[], offset);
      const lights = pasteCarried(editor.map, copied as CopiedStamps, pasted, offset);
      return { command: together([addStamps(layerId, pasted), ...lights]), ids: pasted.map((s) => s.id) };
    },
    menu(ids) {
      const blocking = stamps(ids).every((s) => s.blocksLight);
      const toggleBlocking = () => editor.run(update(new Map(ids.map((id) => [id, { blocksLight: !blocking }]))));
      return [
        { label: "Bring to Front", action: () => editor.run(onStampLayers((id) => restackStamps(id, ids, true))) },
        { label: "Send to Back", action: () => editor.run(onStampLayers((id) => restackStamps(id, ids, false))) },
        { label: "Blocks Light", checked: blocking, action: toggleBlocking },
        "separator",
        ...swapActionIds.flatMap((id) => actions.get(id) ?? []).map(menuItem),
      ];
    },
  };
}
