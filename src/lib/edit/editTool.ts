import { Graphics } from "pixi.js";
import type { MapScene } from "$lib/canvas/scene";
import type { CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { updateStamps, type StampProps } from "$lib/map/commands";
import type { Editor } from "$lib/map/editor";
import { rectBetween, rectTouches } from "./box";
import type { Selection } from "./selection";

const ACCENT = 0xd9a441;

type Gesture = { kind: "move"; from: Point; offset: Point } | { kind: "box"; from: Point; to: Point; additive: boolean };

export function createEditTool(editor: Editor, layerId: string, selection: Selection): CanvasTool {
  const outlines = new Graphics();
  const marquee = new Graphics();
  let scene: MapScene;
  let gesture: Gesture | null = null;
  let unsubscribe: (() => void)[] = [];

  function layer() {
    const found = editor.map.layers.find((l) => l.id === layerId);
    if (!found) throw new Error(`No layer with id ${layerId}`);
    return found;
  }

  function draw() {
    outlines.clear();
    for (const id of selection.ids) {
      const corners = scene.stampCorners(id);
      if (corners) outlines.poly(corners).stroke({ color: ACCENT, width: 1, pixelLine: true });
    }
    marquee.clear();
    if (gesture?.kind === "box") {
      const rect = rectBetween(gesture.from, gesture.to);
      marquee
        .rect(rect.x, rect.y, rect.width, rect.height)
        .fill({ color: ACCENT, alpha: 0.12 })
        .stroke({ color: ACCENT, width: 1, pixelLine: true });
    }
  }

  function finishMove(offset: Point) {
    if (offset.x === 0 && offset.y === 0) return;
    const changes = new Map<string, Partial<StampProps>>();
    for (const stamp of layer().stamps) {
      if (selection.ids.has(stamp.id)) changes.set(stamp.id, { x: stamp.x + offset.x, y: stamp.y + offset.y });
    }
    editor.run(updateStamps(layerId, changes));
  }

  function finishBox(from: Point, to: Point, additive: boolean) {
    const rect = rectBetween(from, to);
    const boxed = layer()
      .stamps.map((stamp) => stamp.id)
      .filter((id) => {
        const corners = scene.stampCorners(id);
        return corners !== null && rectTouches(rect, corners);
      });
    selection.set(additive ? [...selection.ids, ...boxed] : boxed);
  }

  return {
    attach(overlay, mapScene) {
      scene = mapScene;
      overlay.addChild(outlines, marquee);
      unsubscribe = [
        editor.subscribe(() => {
          selection.retain(new Set(layer().stamps.map((s) => s.id)));
          draw();
        }),
        selection.subscribe(draw),
      ];
    },
    detach() {
      // Letting go of Ctrl mid-drag should still land the move rather than drop it.
      this.up();
      for (const stop of unsubscribe) stop();
      outlines.destroy();
      marquee.destroy();
    },
    down(point, event) {
      const hit = scene.stampAt(layer(), point);
      if (hit && event.shiftKey) {
        selection.toggle(hit);
      } else if (hit) {
        if (!selection.ids.has(hit)) selection.set([hit]);
        gesture = { kind: "move", from: point, offset: { x: 0, y: 0 } };
      } else {
        if (!event.shiftKey) selection.set([]);
        gesture = { kind: "box", from: point, to: point, additive: event.shiftKey };
      }
    },
    move(point) {
      if (gesture?.kind === "move") {
        gesture.offset = { x: point.x - gesture.from.x, y: point.y - gesture.from.y };
        scene.offsetStamps(layer(), selection.ids, gesture.offset);
        draw();
      } else if (gesture?.kind === "box") {
        gesture.to = point;
        draw();
      }
    },
    up() {
      const finished = gesture;
      gesture = null;
      if (finished?.kind === "move") finishMove(finished.offset);
      if (finished?.kind === "box") finishBox(finished.from, finished.to, finished.additive);
      draw();
    },
    leave() {},
  };
}
