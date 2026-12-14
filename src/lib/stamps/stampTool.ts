import { Sprite, Texture } from "pixi.js";
import { loadPick } from "$lib/assets/loadPick";
import { drawAsset, type Pick } from "$lib/assets/pick";
import type { CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { snapPoint } from "$lib/grid/snap";
import { addStamps } from "$lib/map/commands";
import type { Editor } from "$lib/map/editor";
import { createStamp, stampScale } from "./stamp";

export function createStampTool(
  editor: Editor,
  pick: Pick,
  layerId: string,
  snap: boolean,
  placeScale: number,
  blocksLight: boolean,
  onstop: () => void,
): CanvasTool {
  const preview = new Sprite({ texture: Texture.EMPTY, anchor: 0.5, alpha: 0.6, visible: false });
  let next = drawAsset(pick);
  let pointer: Point | null = null;
  // Loads can finish after the tool is swapped out, when the preview sprite is already destroyed.
  let attached = true;
  const loaded = loadPick(pick, (path) => {
    if (attached && path === next.path) showNext();
  });

  const scale = () => stampScale(editor.map.cellSize, next.pixelsPerCell) * placeScale;

  function placeAt(point: Point) {
    if (!snap) return point;
    const size = { width: preview.texture.width * scale(), height: preview.texture.height * scale() };
    return snapPoint(point, size, editor.map.cellSize);
  }

  function showNext() {
    const asset = loaded.get(next.path);
    preview.texture = asset?.texture ?? Texture.EMPTY;
    preview.scale.set(scale());
    preview.visible = asset !== undefined && pointer !== null;
    if (pointer) {
      const at = placeAt(pointer);
      preview.position.set(at.x, at.y);
    }
  }

  return {
    menu: () => [{ label: "Stop Placing", shortcut: "Esc", action: onstop }],
    attach: ({ overlay }) => overlay.addChild(preview),
    detach: () => {
      attached = false;
      preview.destroy();
    },
    move: (point) => {
      pointer = point;
      showNext();
    },
    leave: () => {
      pointer = null;
      preview.visible = false;
    },
    down: (point) => {
      const asset = loaded.get(next.path);
      if (!asset) return;
      editor.run(addStamps(layerId, [{ ...createStamp(asset.key, placeAt(point), scale()), blocksLight }]));
      next = drawAsset(pick);
      showNext();
    },
    up: () => {},
    viewChanged: () => {},
  };
}
