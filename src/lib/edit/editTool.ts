import { Graphics } from "pixi.js";
import { createLabel, showLabel } from "$lib/canvas/label";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { snapPoint, type Size } from "$lib/grid/snap";
import type { Editor } from "$lib/map/editor";
import { shortcut, type MenuEntry } from "$lib/ui/menu";
import { rectBetween, rectTouches } from "./box";
import type { Clipboard } from "./clipboard.svelte";
import type { EditableLayer, Edit } from "./editable";
import { clipboardMenu, flipItems } from "./edits";
import { ACCENT, boundsOf, center, distance, drawGizmo, drawRubberBand, handleAt } from "./gizmo";
import type { Selection } from "./selection";
import { QUARTER_TURN, snapAngle, type Change } from "./transform";

type Grab = (change: Change) => Edit;

// A move snaps the item that was grabbed; the rest of the selection follows by the same offset.
type Gesture =
  | { kind: "move"; from: Point; grab: Grab; anchor: Point; anchorSize: Size }
  | { kind: "scale"; center: Point; startDistance: number; grab: Grab }
  | { kind: "rotate"; center: Point; startAngle: number; grab: Grab }
  | { kind: "box"; from: Point; to: Point; additive: boolean };

const angle = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);

export function createEditTool(
  editor: Editor,
  activeLayerId: string,
  editableFor: (layerId: string) => EditableLayer,
  selection: Selection,
  clipboard: Clipboard,
  snap: boolean,
  onactivate: (layerId: string) => void,
): CanvasTool {
  const outlines = new Graphics();
  const gizmo = new Graphics();
  const label = createLabel();
  let context: CanvasContext;
  let gesture: Gesture | null = null;
  let unsubscribe: (() => void)[] = [];
  // Follows a click onto an item on another layer of the same kind. The page only hears of it once the click is done,
  // because making that layer active swaps in a new tool, which would drop the drag the click began or close its
  // right-click menu.
  let layerId = activeLayerId;
  let layer = editableFor(layerId);

  function follow(id: string) {
    layerId = id;
    layer = editableFor(id);
  }

  function activateLayer() {
    if (layerId !== activeLayerId) onactivate(layerId);
  }

  // The topmost item under the point on any layer of this kind that can be seen and changed. A selected item on this
  // layer comes first, so an item drawn under another layer's can still be dragged once it is selected.
  function itemUnder(point: Point) {
    const own = layer.itemAt(point, context);
    if (own && selection.ids.has(own)) return { layerId, id: own };
    for (const candidate of editor.map.layers.toReversed()) {
      if (candidate.kind !== layer.kind || !candidate.visible || candidate.locked) continue;
      const id = editableFor(candidate.id).itemAt(point, context);
      if (id) return { layerId: candidate.id, id };
    }
    return null;
  }

  const outlinePoints = (id: string) => layer.outline(id, context).flat();
  const grabSelection = () => layer.grab([...selection.ids]);
  const px = () => 1 / context.zoom();

  function bounds() {
    const points = [...selection.ids].flatMap(outlinePoints);
    return points.length === 0 ? null : boundsOf(points);
  }

  function draw() {
    outlines.clear();
    for (const id of selection.ids) {
      for (const ring of layer.outline(id, context)) outlines.poly(ring).stroke({ color: ACCENT, width: 1, pixelLine: true });
    }

    gizmo.clear();
    if (gesture?.kind === "box") return drawRubberBand(gizmo, gesture.from, gesture.to);
    const box = bounds();
    if (box) drawGizmo(gizmo, box, px());
  }

  function preview(grab: Grab, change: Change) {
    const { command, ids } = grab(change);
    editor.preview(command);
    // A texture patch is named by where it lies, so one that moves comes back under a new name.
    if (ids.length !== selection.ids.size || ids.some((id) => !selection.ids.has(id))) selection.set(ids);
  }

  function moveOffset(move: Extract<Gesture, { kind: "move" }>, point: Point): Point {
    const offset = { x: point.x - move.from.x, y: point.y - move.from.y };
    if (!snap) return offset;
    const landing = { x: move.anchor.x + offset.x, y: move.anchor.y + offset.y };
    const snapped = snapPoint(landing, move.anchorSize, editor.map.cellSize);
    return { x: snapped.x - move.anchor.x, y: snapped.y - move.anchor.y };
  }

  function finishBox(from: Point, to: Point, additive: boolean) {
    const rect = rectBetween(from, to);
    const boxed = layer.ids().filter((id) => {
      const points = outlinePoints(id);
      return points.length > 0 && rectTouches(rect, points);
    });
    selection.set(additive ? [...selection.ids, ...boxed] : boxed);
  }

  return {
    attach(canvas) {
      context = canvas;
      context.overlay.addChild(outlines, gizmo, label);
      unsubscribe = [
        editor.subscribe(() => {
          // Opening another map tells this tool before the page swaps it for one on the new map's layers.
          if (!editor.map.layers.some((l) => l.id === layerId)) return;
          selection.retain(new Set(layer.ids()));
          draw();
        }),
        selection.subscribe(draw),
      ];
    },
    detach() {
      // Letting go of Ctrl mid-drag should still land the change rather than drop it.
      this.up();
      for (const stop of unsubscribe) stop();
      outlines.destroy();
      gizmo.destroy();
      label.destroy();
    },
    down(point, event) {
      const box = bounds();
      const handle = box && handleAt(box, point, px());
      if (box && handle) {
        const pivot = center(box);
        const grab = grabSelection();
        gesture =
          handle === "rotate"
            ? { kind: "rotate", center: pivot, startAngle: angle(pivot, point), grab }
            : { kind: "scale", center: pivot, startDistance: distance(pivot, point), grab };
        return;
      }

      const hit = itemUnder(point);
      // A selection stays on one layer, so Shift only adds items from the layer it is on.
      if (hit && event.shiftKey && hit.layerId === layerId) {
        selection.toggle(hit.id);
      } else if (hit) {
        follow(hit.layerId);
        if (!selection.ids.has(hit.id)) selection.set([hit.id]);
        const grabbed = boundsOf(outlinePoints(hit.id));
        const anchorSize = { width: grabbed.width, height: grabbed.height };
        gesture = { kind: "move", from: point, grab: grabSelection(), anchor: center(grabbed), anchorSize };
      } else {
        if (!event.shiftKey) selection.set([]);
        gesture = { kind: "box", from: point, to: point, additive: event.shiftKey };
      }
    },
    move(point, event) {
      if (!gesture) {
        const box = bounds();
        const handle = box && handleAt(box, point, px());
        context.setCursor(handle === "rotate" ? "grab" : handle === "scale" ? "nwse-resize" : "");
        // The canvas has no tooltips, so the knob says how to snap while the pointer is over it.
        if (handle === "rotate") showLabel(label, "Shift: 15° steps   Alt: 90°", point, context.zoom());
        else label.visible = false;
        return;
      }
      switch (gesture.kind) {
        case "move":
          preview(gesture.grab, { kind: "move", offset: moveOffset(gesture, point) });
          break;
        case "scale": {
          const factor = distance(gesture.center, point) / gesture.startDistance;
          preview(gesture.grab, { kind: "scale", center: gesture.center, factor });
          break;
        }
        case "rotate": {
          // Alt rather than Ctrl, since Ctrl is held throughout the Edit mode it lends Place and Scatter.
          const free = angle(gesture.center, point) - gesture.startAngle;
          const turn = event.altKey ? snapAngle(free, QUARTER_TURN) : event.shiftKey ? snapAngle(free) : free;
          preview(gesture.grab, { kind: "rotate", center: gesture.center, angle: turn });
          showLabel(label, `${Math.round((turn * 180) / Math.PI)}°`, point, context.zoom());
          break;
        }
        case "box":
          gesture.to = point;
          draw();
      }
    },
    up() {
      const finished = gesture;
      gesture = null;
      label.visible = false;
      if (finished?.kind === "box") finishBox(finished.from, finished.to, finished.additive);
      else editor.commitPreview();
      draw();
      activateLayer();
    },
    leave() {
      if (!gesture) label.visible = false;
    },
    viewChanged: draw,
    menu(point): MenuEntry[] {
      const hit = itemUnder(point);
      if (hit) {
        follow(hit.layerId);
        if (!selection.ids.has(hit.id)) selection.set([hit.id]);
      }
      const [cut, copy, paste, duplicate] = clipboardMenu(editor, layer, selection, clipboard, snap, () => point);
      if (!hit) {
        return [
          paste,
          "separator",
          { label: "Select All", shortcut: shortcut("A"), action: () => selection.set(layer.ids()) },
          { label: "Deselect", shortcut: "Esc", disabled: selection.ids.size === 0, action: () => selection.set([]) },
        ];
      }
      const ids = [...selection.ids];
      const entries: MenuEntry[] = [
        cut,
        copy,
        paste,
        duplicate,
        "separator",
        { label: "Flip", shortcut: "F", action: () => flipItems(editor, layer, selection) },
        ...(layer.menu?.(ids) ?? []),
        "separator",
        { label: "Delete", shortcut: "Del", action: () => editor.run(layer.remove(ids)) },
      ];
      return entries.map((entry) =>
        entry === "separator"
          ? entry
          : {
              ...entry,
              action: () => {
                entry.action();
                activateLayer();
              },
            },
      );
    },
  };
}
