import { message } from "@tauri-apps/plugin-dialog";
import { Assets, Sprite, Texture } from "pixi.js";
import { assetUrl, importAsset, type PickedAsset } from "$lib/assets/library";
import type { CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { snapPoint } from "$lib/grid/snap";
import { addStamps } from "$lib/map/commands";
import type { Editor } from "$lib/map/editor";
import { createStamp, stampScale } from "./stamp";

export function createStampTool(editor: Editor, picked: PickedAsset, layerId: string, snap: boolean): CanvasTool {
  const preview = new Sprite({ texture: Texture.EMPTY, anchor: 0.5, alpha: 0.6, visible: false });
  let key: string | null = null;

  // Importing on pick rather than on click means the first click places immediately.
  importAsset(picked.asset.path)
    .then(async (imported) => {
      preview.texture = await Assets.load<Texture>(assetUrl(imported));
      key = imported;
    })
    .catch((e) => message(String(e), { title: "Could not load asset", kind: "error" }));

  const scale = () => stampScale(editor.map.cellSize, picked.pixelsPerCell);

  function placeAt(point: Point) {
    if (!snap) return point;
    const size = { width: preview.texture.width * scale(), height: preview.texture.height * scale() };
    return snapPoint(point, size, editor.map.cellSize);
  }

  return {
    attach: ({ overlay }) => overlay.addChild(preview),
    detach: () => preview.destroy(),
    move: (point) => {
      const at = placeAt(point);
      preview.position.set(at.x, at.y);
      preview.scale.set(scale());
      preview.visible = key !== null;
    },
    leave: () => {
      preview.visible = false;
    },
    down: (point) => {
      if (key) editor.run(addStamps(layerId, [createStamp(key, placeAt(point), scale())]));
    },
    up: () => {},
    viewChanged: () => {},
  };
}
