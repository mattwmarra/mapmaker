import { Sprite, Texture } from "pixi.js";
import { loadPick } from "$lib/assets/loadPick";
import { drawAsset, type Pick } from "$lib/assets/pick";
import { createLabel, showLabel } from "$lib/canvas/label";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { QUARTER_TURN } from "$lib/edit/transform";
import { snapPoint } from "$lib/grid/snap";
import { addStamps } from "$lib/map/commands";
import type { Editor } from "$lib/map/editor";
import type { Orientation } from "./orientation";
import { createStamp, stampScale } from "./stamp";

export function createStampTool(
  editor: Editor,
  pick: Pick,
  layerId: string,
  snap: boolean,
  placeScale: number,
  orientation: Orientation,
  blocksLight: boolean,
  onstop: () => void,
): CanvasTool {
  const preview = new Sprite({ texture: Texture.EMPTY, anchor: 0.5, alpha: 0.6, visible: false });
  const label = createLabel();
  let context: CanvasContext;
  let next = drawAsset(pick);
  let pointer: Point | null = null;
  let unsubscribe = () => {};
  // Loads can finish after the tool is swapped out, when the preview sprite is already destroyed.
  let attached = true;
  const loaded = loadPick(pick, (path) => {
    if (attached && path === next.path) showNext();
  });

  const scale = () => stampScale(editor.map.cellSize, next.pixelsPerCell) * placeScale;

  // Snaps the box around the turned stamp, so a long table turned a quarter lies along the grid the other way.
  function placeAt(point: Point) {
    if (!snap) return point;
    const width = preview.texture.width * scale();
    const height = preview.texture.height * scale();
    const cos = Math.abs(Math.cos(orientation.rotation));
    const sin = Math.abs(Math.sin(orientation.rotation));
    return snapPoint(point, { width: width * cos + height * sin, height: width * sin + height * cos }, editor.map.cellSize);
  }

  function showNext() {
    const asset = loaded.get(next.path);
    preview.texture = asset?.texture ?? Texture.EMPTY;
    preview.scale.set(orientation.flipX ? -scale() : scale(), scale());
    preview.rotation = orientation.rotation;
    preview.visible = asset !== undefined && pointer !== null;
    label.visible = false;
    if (pointer) {
      const at = placeAt(pointer);
      preview.position.set(at.x, at.y);
      if (orientation.rotation !== 0 || orientation.flipX) {
        const degrees = `${Math.round((orientation.rotation * 180) / Math.PI)}°`;
        showLabel(label, orientation.flipX ? `${degrees} flipped` : degrees, pointer, context.zoom());
      }
    }
  }

  return {
    menu: () => [
      { label: "Turn", shortcutId: "stamp.turn", action: () => orientation.turn(QUARTER_TURN) },
      { label: "Flip", shortcutId: "stamp.flip", action: () => orientation.flip() },
      "separator",
      { label: "Stop Placing", shortcutId: "selection.escape", action: onstop },
    ],
    attach: (canvas) => {
      context = canvas;
      context.overlay.addChild(preview, label);
      unsubscribe = orientation.subscribe(showNext);
    },
    detach: () => {
      attached = false;
      unsubscribe();
      preview.destroy();
      label.destroy();
    },
    move: (point) => {
      pointer = point;
      showNext();
    },
    leave: () => {
      pointer = null;
      preview.visible = false;
      label.visible = false;
    },
    down: (point) => {
      const asset = loaded.get(next.path);
      if (!asset) return;
      const stamp = createStamp(asset.key, placeAt(point), scale());
      editor.run(addStamps(layerId, [{ ...stamp, rotation: orientation.rotation, flipX: orientation.flipX, blocksLight }]));
      next = drawAsset(pick);
      showNext();
    },
    up: () => {},
    viewChanged: showNext,
  };
}
