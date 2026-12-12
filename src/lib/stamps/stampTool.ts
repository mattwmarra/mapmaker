import { message } from "@tauri-apps/plugin-dialog";
import { Assets, Sprite, Texture } from "pixi.js";
import { assetUrl, importAsset, type PickedAsset } from "$lib/assets/library";
import type { CanvasTool } from "$lib/canvas/tool";
import { addStamps } from "$lib/map/commands";
import type { Editor } from "$lib/map/editor";
import { createStamp, stampScale } from "./stamp";

export function createStampTool(editor: Editor, picked: PickedAsset): CanvasTool {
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

  return {
    attach: (overlay) => overlay.addChild(preview),
    detach: () => preview.destroy(),
    move: (point) => {
      preview.position.set(point.x, point.y);
      preview.scale.set(scale());
      preview.visible = key !== null;
    },
    leave: () => {
      preview.visible = false;
    },
    down: (point) => {
      const layer = editor.map.layers.at(-1);
      if (!key || !layer) return;
      editor.run(addStamps(layer.id, [createStamp(key, point, scale())]));
    },
  };
}
