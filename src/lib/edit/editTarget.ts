import type { AssetKind } from "$lib/assets/library";
import { floorEditable } from "$lib/floors/floorEditable";
import { labelEditable } from "$lib/labels/labelEditable";
import { lightEditable } from "$lib/lighting/lightEditable";
import type { Editor } from "$lib/map/editor";
import { paintEditable } from "$lib/paint/paintEditable";
import { pathEditable } from "$lib/paths/pathEditable";
import { stampEditable } from "$lib/stamps/stampEditable";
import { structureEditable } from "$lib/structures/structureEditable";
import { waterEditable } from "$lib/water/waterEditable";
import type { EditableLayer } from "./editable";

// pickArt opens the art picker for the selected part of a structure.
export function editableFor(editor: Editor, layerId: string, pickArt: (kind: AssetKind) => void): EditableLayer {
  const layer = editor.map.layers.find((l) => l.id === layerId)!;
  switch (layer.kind) {
    case "stamps":
      return stampEditable(editor, layerId);
    case "paint":
      return paintEditable(editor, layerId);
    case "floor":
      return floorEditable(editor, layerId);
    case "water":
      return waterEditable(editor, layerId);
    case "paths":
      return pathEditable(editor, layerId);
    case "structure":
      return structureEditable(editor, layerId, pickArt);
    case "lighting":
      return lightEditable(editor, layerId);
    case "labels":
      return labelEditable(editor, layerId);
  }
}
