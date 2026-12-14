import { Graphics } from "pixi.js";
import { createLabel, showLabel } from "$lib/canvas/label";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { snapPoint, type Size } from "$lib/grid/snap";
import { removeStamps, restackStamps, updateStamps } from "$lib/map/commands";
import { stampLayer, type Stamp } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { shortcut, type MenuEntry } from "$lib/ui/menu";
import { rectBetween, rectTouches, type Rect } from "./box";
import type { StampClipboard } from "./clipboard.svelte";
import { selectedStamps, type Selection } from "./selection";
import { clipboardMenu, flipStamps } from "./stampEdits";
import { moved, QUARTER_TURN, rotated, scaled, snapAngle, type StampChanges } from "./transform";

const ACCENT = 0xd9a441;
// Screen pixels, converted to map pixels at draw time so handles stay the same size at any zoom.
const HANDLE_SIZE = 8;
const HANDLE_REACH = 10;
const ROTATE_HANDLE_GAP = 28;

type Handle = "scale" | "rotate";

// A move snaps the stamp that was grabbed; the rest of the selection follows by the same offset.
type Gesture =
  | { kind: "move"; from: Point; originals: Stamp[]; anchor: Point; anchorSize: Size }
  | { kind: "scale"; center: Point; startDistance: number; originals: Stamp[] }
  | { kind: "rotate"; center: Point; startAngle: number; originals: Stamp[] }
  | { kind: "box"; from: Point; to: Point; additive: boolean };

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);
const center = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

function boundsOf(corners: Point[]): Rect {
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  return rectBetween({ x: Math.min(...xs), y: Math.min(...ys) }, { x: Math.max(...xs), y: Math.max(...ys) });
}

function boxCorners(r: Rect): Point[] {
  return [
    { x: r.x, y: r.y },
    { x: r.x + r.width, y: r.y },
    { x: r.x + r.width, y: r.y + r.height },
    { x: r.x, y: r.y + r.height },
  ];
}

export function createEditTool(
  editor: Editor,
  activeLayerId: string,
  selection: Selection,
  clipboard: StampClipboard,
  snap: boolean,
  onactivate: (layerId: string) => void,
): CanvasTool {
  const outlines = new Graphics();
  const gizmo = new Graphics();
  const label = createLabel();
  let context: CanvasContext;
  let gesture: Gesture | null = null;
  let unsubscribe: (() => void)[] = [];
  // Follows a click onto a stamp on another layer. The page only hears of it once the click is done, because making
  // that layer active swaps in a new tool, which would drop the drag the click began or close its right-click menu.
  let layerId = activeLayerId;

  const layer = () => stampLayer(editor.map, layerId);

  function activateLayer() {
    if (layerId !== activeLayerId) onactivate(layerId);
  }

  // The topmost stamp under the point on any layer that can be seen and changed. A selected stamp on this layer comes
  // first, so a stamp drawn under another layer's art can still be dragged once it is selected.
  function stampUnder(point: Point) {
    const own = context.scene.stampAt(layer(), point);
    if (own && selection.ids.has(own)) return { layerId, id: own };
    for (const candidate of editor.map.layers.toReversed()) {
      if (candidate.kind !== "stamps" || !candidate.visible || candidate.locked) continue;
      const id = context.scene.stampAt(candidate, point);
      if (id) return { layerId: candidate.id, id };
    }
    return null;
  }

  // Copies, because previews change the live stamps that every frame of the drag is measured from.
  function selectionSnapshot() {
    return selectedStamps(editor.map, layerId, selection.ids).map((s) => ({ ...s }));
  }

  function bounds(): Rect | null {
    const corners = [...selection.ids].flatMap((id) => context.scene.stampCorners(id) ?? []);
    return corners.length === 0 ? null : boundsOf(corners);
  }

  const px = () => 1 / context.zoom();
  const rotateHandle = (box: Rect) => ({ x: box.x + box.width / 2, y: box.y - ROTATE_HANDLE_GAP * px() });

  function handleAt(point: Point): Handle | null {
    const box = bounds();
    if (!box) return null;
    const reach = HANDLE_REACH * px();
    if (distance(point, rotateHandle(box)) <= reach) return "rotate";
    if (boxCorners(box).some((corner) => distance(point, corner) <= reach)) return "scale";
    return null;
  }

  function draw() {
    outlines.clear();
    for (const id of selection.ids) {
      const corners = context.scene.stampCorners(id);
      if (corners) outlines.poly(corners).stroke({ color: ACCENT, width: 1, pixelLine: true });
    }

    gizmo.clear();
    if (gesture?.kind === "box") {
      const rect = rectBetween(gesture.from, gesture.to);
      gizmo
        .rect(rect.x, rect.y, rect.width, rect.height)
        .fill({ color: ACCENT, alpha: 0.12 })
        .stroke({ color: ACCENT, width: 1, pixelLine: true });
      return;
    }
    const box = bounds();
    if (!box) return;
    const size = HANDLE_SIZE * px();
    const knob = rotateHandle(box);
    gizmo
      .rect(box.x, box.y, box.width, box.height)
      .moveTo(box.x + box.width / 2, box.y)
      .lineTo(knob.x, knob.y)
      .stroke({ color: ACCENT, width: 1, alpha: 0.7, pixelLine: true });
    for (const corner of boxCorners(box)) {
      gizmo.rect(corner.x - size / 2, corner.y - size / 2, size, size);
    }
    gizmo.circle(knob.x, knob.y, size / 2 + px()).fill(0xffffff).stroke({ color: ACCENT, width: 1, pixelLine: true });
  }

  function preview(changes: StampChanges) {
    editor.preview(updateStamps(layerId, changes));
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
    const boxed = layer()
      .stamps.map((stamp) => stamp.id)
      .filter((id) => {
        const corners = context.scene.stampCorners(id);
        return corners !== null && rectTouches(rect, corners);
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
          const current = editor.map.layers.find((l) => l.id === layerId);
          if (current?.kind !== "stamps") return;
          selection.retain(new Set(current.stamps.map((s) => s.id)));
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
      const handle = handleAt(point);
      const box = bounds();
      if (handle && box) {
        const pivot = center(box);
        const originals = selectionSnapshot();
        gesture =
          handle === "rotate"
            ? { kind: "rotate", center: pivot, startAngle: angle(pivot, point), originals }
            : { kind: "scale", center: pivot, startDistance: distance(pivot, point), originals };
        return;
      }

      const hit = stampUnder(point);
      // A selection stays on one layer, so Shift only adds stamps from the layer it is on.
      if (hit && event.shiftKey && hit.layerId === layerId) {
        selection.toggle(hit.id);
      } else if (hit) {
        layerId = hit.layerId;
        if (!selection.ids.has(hit.id)) selection.set([hit.id]);
        const originals = selectionSnapshot();
        const grabbed = originals.find((s) => s.id === hit.id);
        const corners = context.scene.stampCorners(hit.id);
        if (!grabbed || !corners) return;
        const { width, height } = boundsOf(corners);
        gesture = { kind: "move", from: point, originals, anchor: { x: grabbed.x, y: grabbed.y }, anchorSize: { width, height } };
      } else {
        if (!event.shiftKey) selection.set([]);
        gesture = { kind: "box", from: point, to: point, additive: event.shiftKey };
      }
    },
    move(point, event) {
      if (!gesture) {
        const handle = handleAt(point);
        context.setCursor(handle === "rotate" ? "grab" : handle === "scale" ? "nwse-resize" : "");
        // The canvas has no tooltips, so the knob says how to snap while the pointer is over it.
        if (handle === "rotate") showLabel(label, "Shift: 15° steps   Alt: 90°", point, context.zoom());
        else label.visible = false;
        return;
      }
      switch (gesture.kind) {
        case "move":
          preview(moved(gesture.originals, moveOffset(gesture, point)));
          break;
        case "scale":
          preview(scaled(gesture.originals, gesture.center, distance(gesture.center, point) / gesture.startDistance));
          break;
        case "rotate": {
          // Alt rather than Ctrl, since Ctrl is held throughout the Edit mode it lends Place and Scatter.
          const free = angle(gesture.center, point) - gesture.startAngle;
          const turn = event.altKey ? snapAngle(free, QUARTER_TURN) : event.shiftKey ? snapAngle(free) : free;
          preview(rotated(gesture.originals, gesture.center, turn));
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
      const hit = stampUnder(point);
      if (hit) {
        layerId = hit.layerId;
        if (!selection.ids.has(hit.id)) selection.set([hit.id]);
      }
      const [cut, copy, paste, duplicate] = clipboardMenu(editor, layerId, selection, clipboard, snap, () => point);
      if (!hit) {
        return [
          paste,
          "separator",
          { label: "Select All", shortcut: shortcut("A"), action: () => selection.set(layer().stamps.map((s) => s.id)) },
          { label: "Deselect", shortcut: "Esc", disabled: selection.ids.size === 0, action: () => selection.set([]) },
        ];
      }
      const ids = [...selection.ids];
      const blocking = selectedStamps(editor.map, layerId, selection.ids).every((s) => s.blocksLight);
      const toggleBlocking = () => editor.run(updateStamps(layerId, new Map(ids.map((id) => [id, { blocksLight: !blocking }]))));
      const entries: MenuEntry[] = [
        cut,
        copy,
        paste,
        duplicate,
        "separator",
        { label: "Flip", shortcut: "F", action: () => flipStamps(editor, layerId, selection) },
        { label: "Bring to Front", action: () => editor.run(restackStamps(layerId, ids, true)) },
        { label: "Send to Back", action: () => editor.run(restackStamps(layerId, ids, false)) },
        { label: "Blocks Light", checked: blocking, action: toggleBlocking },
        "separator",
        { label: "Delete", shortcut: "Del", action: () => editor.run(removeStamps(layerId, ids)) },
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
